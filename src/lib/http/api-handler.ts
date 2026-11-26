import "server-only";

import { randomUUID } from "node:crypto";
import { z } from "zod";

import { unavailable } from "../db/access.ts";
import { consumeApiLimit } from "../rate-limit/api-limit.ts";
import { emptyBodySchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "../../modules/auth/schemas.ts";
import { passwordResetService } from "../../modules/auth/password-reset.ts";
import { inspectSession, login, logout, register } from "../../modules/auth/service.ts";
import { readSessionCookie, sessionCookie } from "../../modules/auth/session-cookie.ts";
import { createWedding } from "../../modules/weddings/create-service.ts";
import { readWeddingContext } from "../../modules/weddings/read-service.ts";
import { createWeddingSchema, creationKeySchema, weddingSettingsSchema } from "../../modules/weddings/schemas.ts";
import { updateWeddingSettings } from "../../modules/weddings/settings-service.ts";
import { teamService } from "../../modules/weddings/team-service.ts";
import { acceptTeamInviteSchema, inviteTeamSchema, memberRemovalSchema, replaceTeamInviteSchema, teamInviteListSchema, teamListSchema } from "../../modules/weddings/team-schemas.ts";
import { ApiError } from "./errors.ts";
import { errorResponse, successResponse } from "./responses.ts";
import { readJson, requireEmptyBody, validateOrigin } from "./request-validation.ts";

function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path.join(".") || "_form";
    (fieldErrors[field] ??= []).push(issue.code === "unrecognized_keys" ? "Remove unsupported fields." : issue.message);
  }
  throw new ApiError(422, "VALIDATION_FAILED", "Please check the highlighted fields.", false, fieldErrors);
}

/** Injection is for isolated wrapper tests only; the runtime always uses MongoDB. */
function queryInput(url: URL) {
  const values: Record<string, string> = Object.create(null);
  for (const [key, value] of url.searchParams) {
    if (Object.hasOwn(values, key)) throw new ApiError(422, "VALIDATION_FAILED", "Query parameters must be supplied once.");
    values[key] = value;
  }
  return values;
}

export function createApiHandler(limit = consumeApiLimit, resets = passwordResetService, team = teamService) {
  return async function handle(request: Request) {
    const requestId = randomUUID();
    let rateHeaders: Record<string, string> = {};
    let response: Response;
    try {
      let allowance;
      try { allowance = await limit(request); } catch { throw unavailable(); }
      rateHeaders = allowance.headers;
      if (!allowance.allowed) {
        rateHeaders["Retry-After"] = String(allowance.retryAfter);
        throw new ApiError(429, "API_RATE_LIMITED", "Too many requests. Please try again shortly.", true);
      }
      const url = new URL(request.url);
      const weddingId = /^\/api\/weddings\/([a-f0-9]{24})$/i.exec(url.pathname)?.[1];
      const teamRoute = /^\/api\/weddings\/([a-fA-F0-9]{24})\/(members|team-invitations)(?:\/([a-fA-F0-9]{24})(\/replace)?)?$/.exec(url.pathname);
      const acceptingInvite = url.pathname === "/api/team-invitations/accept";
      const [, teamWeddingId, resource, target, replace] = teamRoute ?? [];
      const teamMethods = resource === "members"
        ? (replace ? [] : target ? ["DELETE"] : ["GET"])
        : target ? [replace ? "POST" : "DELETE"] : ["GET", "POST"];
      const paths: Record<string, string> = {
        "/api/auth/register": "POST", "/api/auth/login": "POST",
        "/api/auth/session": "GET", "/api/auth/logout": "POST",
        "/api/auth/forgot-password": "POST", "/api/auth/reset-password": "POST",
        "/api/weddings": "POST",
      };
      const methods = teamRoute ? teamMethods : acceptingInvite ? ["POST"] : weddingId ? ["GET", "PATCH"] : [paths[url.pathname]].filter(Boolean);
      if (!methods.length) throw new ApiError(404, "RESOURCE_NOT_FOUND", "This resource is not available.");
      if (!methods.includes(request.method)) {
        rateHeaders.Allow = methods.join(", ");
        throw new ApiError(405, "METHOD_NOT_ALLOWED", "This request method is not supported.");
      }
      const teamQuery = teamRoute && (request.method === "GET" || (request.method === "DELETE" && resource === "members"));
      if (url.search && !teamQuery) throw new ApiError(422, "VALIDATION_FAILED", "This endpoint does not accept query parameters.");
      if (teamRoute || acceptingInvite) {
        const token = readSessionCookie(request);
        if (request.method !== "GET") validateOrigin(request);
        if (request.method !== "POST") await requireEmptyBody(request);
        if (acceptingInvite) {
          const { token: invitationToken } = validate(acceptTeamInviteSchema, await readJson(request));
          response = successResponse(await team.accept(token, invitationToken), { requestId });
        } else if (request.method === "GET") {
          const data = resource === "members"
            ? await team.members(token, teamWeddingId, validate(teamListSchema, queryInput(url)))
            : await team.invitations(token, teamWeddingId, validate(teamInviteListSchema, queryInput(url)));
          response = successResponse(data, { requestId });
        } else if (request.method === "DELETE") {
          if (resource === "members") {
            const { expectedVersion } = validate(memberRemovalSchema, queryInput(url));
            await team.removeOrganiser(token, teamWeddingId, target, expectedVersion);
          } else await team.revokeInvitation(token, teamWeddingId, target);
          response = new Response(null, { status: 204, headers: { "X-Request-Id": requestId, "Cache-Control": "private, no-store" } });
        } else {
          const body = await readJson(request);
          if (replace) validate(replaceTeamInviteSchema, body);
          const data = replace ? await team.replace(token, teamWeddingId, target)
            : await team.invite(token, teamWeddingId, validate(inviteTeamSchema, body));
          response = successResponse(data, { requestId, status: 201 });
        }
      } else if (request.method === "GET") {
        if (request.body || Number(request.headers.get("content-length") || 0) > 0) throw new ApiError(400, "INVALID_JSON", "This request must not have a body.");
        const token = readSessionCookie(request);
        if (weddingId) {
          const { wedding } = await readWeddingContext(token, weddingId);
          response = successResponse(wedding, { requestId });
        } else {
          const session = await inspectSession(token);
          response = successResponse({ authenticated: Boolean(session), user: session?.user || null, expiresAt: session?.expiresAt || null }, { requestId });
          if (token && !session) response.headers.set("Set-Cookie", sessionCookie(""));
        }
      } else {
        validateOrigin(request);
        const body = await readJson(request);
        if (weddingId) {
          const wedding = await updateWeddingSettings(readSessionCookie(request), weddingId, validate(weddingSettingsSchema, body));
          response = successResponse(wedding, { requestId });
        } else if (url.pathname === "/api/weddings") {
          const result = await createWedding(readSessionCookie(request), validate(creationKeySchema, request.headers.get("idempotency-key")), validate(createWeddingSchema, body));
          response = successResponse(result.wedding, { requestId, status: result.replayed ? 200 : 201 });
        } else if (url.pathname === "/api/auth/register") {
          response = successResponse(await register(validate(registerSchema, body)), { requestId });
        } else if (url.pathname === "/api/auth/login") {
          const result = await login(validate(loginSchema, body), readSessionCookie(request));
          response = successResponse({ user: result.user, expiresAt: result.expiresAt.toISOString() }, { requestId });
          response.headers.set("Set-Cookie", sessionCookie(result.token, result.expiresAt));
        } else if (url.pathname === "/api/auth/forgot-password") {
          response = successResponse(await resets.request(validate(forgotPasswordSchema, body)), { requestId, status: 202 });
        } else if (url.pathname === "/api/auth/reset-password") {
          response = successResponse(await resets.reset(validate(resetPasswordSchema, body)), { requestId });
          response.headers.set("Set-Cookie", sessionCookie(""));
        } else {
          validate(emptyBodySchema, body);
          await logout(readSessionCookie(request));
          response = new Response(null, { status: 204, headers: { "X-Request-Id": requestId, "Cache-Control": "private, no-store", "Set-Cookie": sessionCookie("") } });
        }
      }
    } catch (error) { response = errorResponse(error, requestId); }
    for (const [name, value] of Object.entries(rateHeaders)) response.headers.set(name, value);
    return response;
  };
}

export const handleApiRequest = createApiHandler();

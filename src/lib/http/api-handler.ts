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
import { createWeddingSchema, creationKeySchema } from "../../modules/weddings/schemas.ts";
import { ApiError } from "./errors.ts";
import { errorResponse, successResponse } from "./responses.ts";
import { readJson, validateOrigin } from "./request-validation.ts";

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
export function createApiHandler(limit = consumeApiLimit, resets = passwordResetService) {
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
      const paths: Record<string, "POST" | "GET"> = {
        "/api/auth/register": "POST", "/api/auth/login": "POST",
        "/api/auth/session": "GET", "/api/auth/logout": "POST",
        "/api/auth/forgot-password": "POST", "/api/auth/reset-password": "POST",
        "/api/weddings": "POST",
      };
      const method = paths[url.pathname];
      if (!method) throw new ApiError(404, "RESOURCE_NOT_FOUND", "This resource is not available.");
      if (request.method !== method) {
        rateHeaders.Allow = method;
        throw new ApiError(405, "METHOD_NOT_ALLOWED", "This request method is not supported.");
      }
      if (url.search) throw new ApiError(422, "VALIDATION_FAILED", "This endpoint does not accept query parameters.");
      if (method === "GET") {
        if (request.body || Number(request.headers.get("content-length") || 0) > 0) throw new ApiError(400, "INVALID_JSON", "This request must not have a body.");
        const token = readSessionCookie(request);
        const session = await inspectSession(token);
        response = successResponse({ authenticated: Boolean(session), user: session?.user || null, expiresAt: session?.expiresAt || null }, { requestId });
        if (token && !session) response.headers.set("Set-Cookie", sessionCookie(""));
      } else {
        validateOrigin(request);
        const body = await readJson(request);
        if (url.pathname === "/api/weddings") {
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

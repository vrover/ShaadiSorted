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
import { listFunctions, readFunction, createFunction, editFunction, deleteFunction, notifications, deletionPreview, continueDeletion } from "../../modules/functions/service.ts";
import { functionInputSchema, functionEditSchema } from "../../modules/functions/schemas.ts";
import {listTasks,readTask,createTask,editTask,deleteTask,taskOptions} from "../../modules/tasks/service.ts";
import {taskCreateSchema,taskPatchSchema,taskListSchema,optionQuerySchema} from "../../modules/tasks/schemas.ts";
import {listVendors,readVendor,createVendor,editVendor,deleteVendor,vendorFunctionOptions} from "../../modules/vendors/service.ts";
import {vendorCreateSchema,vendorPatchSchema,vendorListSchema,vendorOptionsSchema} from "../../modules/vendors/schemas.ts";
import {listHouseholds,readHousehold,createHousehold,editHousehold,setHouseholdInvitation,householdOptions,deleteHousehold,continueHouseholdDeletion,householdDeletionPreview} from "../../modules/households/service.ts";
import {householdCreateSchema,householdPatchSchema,householdListSchema,householdOptionsSchema,eligibilitySchema} from "../../modules/households/schemas.ts";
import {gallery} from "../../modules/gallery/service.ts";
import {albumCreateSchema,albumPatchSchema,mediaId,mediaPageSchema,photoListSchema,photoPatchSchema,uploadSchema} from "../../modules/gallery/schemas.ts";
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
      const mediaRoute=/^\/api\/weddings\/([a-f0-9]{24})\/(albums|photos|uploads|gallery-options|gallery-recovery)(?:\/([a-z0-9-]+))?(?:\/(complete|cleanup))?$/i.exec(url.pathname);
      if(mediaRoute){
        const [,wid,kind,id,action]=mediaRoute,token=readSessionCookie(request);
        if((action&&!(kind==="uploads"&&action==="complete"||kind==="photos"&&action==="cleanup"))||(["gallery-options","gallery-recovery"].includes(kind)&&(id||action)))throw new ApiError(404,"RESOURCE_NOT_FOUND","Route not found.");
        if(id)validate(kind==="uploads"?z.uuid():mediaId,id);
        const allowed=kind==="gallery-options"||kind==="gallery-recovery"?["GET"]:action?["POST"]:kind==="uploads"?(id?["GET"]:["POST"]):id?["GET","PATCH","DELETE"]:kind==="albums"?["GET","POST"]:["GET"];
        if(!allowed.includes(request.method)){rateHeaders.Allow=allowed.join(", ");throw new ApiError(405,"METHOD_NOT_ALLOWED","Unsupported method.");}
        if(request.method==="GET"){
          await requireEmptyBody(request);
          if(kind==="gallery-options"){const q=validate(z.strictObject({kind:z.enum(["albums","functions"]),cursor:mediaId.optional()}),queryInput(url));response=successResponse(await gallery.options(token,wid,q.kind,q.cursor),{requestId});}
          else if(kind==="gallery-recovery"){if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");response=successResponse(await gallery.recovery(token,wid),{requestId});}
          else if(id){if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");response=successResponse(kind==="albums"?await gallery.readAlbum(token,wid,id):kind==="photos"?await gallery.readPhoto(token,wid,id):await gallery.uploadStatus(token,wid,id),{requestId});}
          else response=successResponse(kind==="albums"?await gallery.listAlbums(token,wid,validate(mediaPageSchema,queryInput(url)).cursor):await gallery.listPhotos(token,wid,validate(photoListSchema,queryInput(url))),{requestId});
        }else{
          validateOrigin(request);
          if(request.method==="DELETE"){
            await requireEmptyBody(request);const q=validate(z.strictObject({expectedVersion:z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative()),confirm:z.literal("true")}),queryInput(url));
            const result=kind==="albums"?await gallery.deleteAlbum(token,wid,id,q.expectedVersion):await gallery.deletePhoto(token,wid,id,q.expectedVersion);response=successResponse(result,{requestId,status:result.completed?200:202});
          }else{
            if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");const body=await readJson(request);
            if(action){validate(z.strictObject({}),body);if(action==="complete"){const result=await gallery.complete(token,wid,id);if(!result.completed)rateHeaders["Retry-After"]=String("retryAfterSeconds" in result.item?Math.max(1,result.item.retryAfterSeconds):2);response=successResponse(result.item,{requestId,status:result.completed?200:202});}else{const result=await gallery.cleanupPhoto(token,wid,id);response=successResponse(result,{requestId,status:result.completed?200:202});}}
            else if(request.method==="PATCH")response=successResponse(kind==="albums"?await gallery.editAlbum(token,wid,id,validate(albumPatchSchema,body)):await gallery.movePhoto(token,wid,id,validate(photoPatchSchema,body)),{requestId});
            else if(kind==="albums"){const result=await gallery.createAlbum(token,wid,validate(creationKeySchema,request.headers.get("idempotency-key")),validate(albumCreateSchema,body));response=successResponse(result.item,{requestId,status:result.replayed?200:201});}
            else {const result=await gallery.initiate(token,wid,validate(uploadSchema,body));const {replayed,...data}=result;response=successResponse(data,{requestId,status:replayed?200:201});}
          }
        }
        for(const [name,value]of Object.entries(rateHeaders))response.headers.set(name,value);return response;
      }
      const householdRoute=/^\/api\/weddings\/([a-f0-9]{24})\/households(?:\/([a-f0-9]{24}))?(?:\/functions\/([a-f0-9]{24}))?$/i.exec(url.pathname);
      const householdOptionsRoute=/^\/api\/weddings\/([a-f0-9]{24})\/household-options$/i.exec(url.pathname);
      if(householdRoute||householdOptionsRoute){
        const [,wid,hid,fid]=(householdRoute||householdOptionsRoute)!;
        if(fid&&!hid)throw new ApiError(404,"RESOURCE_NOT_FOUND","Household not found.");
        const allowed=householdOptionsRoute?["GET"]:fid?["PUT"]:hid?["GET","PATCH","DELETE"]:["GET","POST"];
        if(!allowed.includes(request.method)){rateHeaders.Allow=allowed.join(", ");throw new ApiError(405,"METHOD_NOT_ALLOWED","Unsupported method.");}
        const token=readSessionCookie(request);
        if(request.method==="GET"){
          await requireEmptyBody(request);
          if(householdOptionsRoute){const q=validate(householdOptionsSchema,queryInput(url));response=successResponse(await householdOptions(token,wid,q.kind,q.cursor,q.householdId),{requestId});}
          else if(hid){if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");response=successResponse(await readHousehold(token,wid,hid),{requestId});}
          else response=successResponse(await listHouseholds(token,wid,validate(householdListSchema,queryInput(url))),{requestId});
        }else{
          validateOrigin(request);
          if(request.method==="DELETE"){
            await requireEmptyBody(request);
            const q=validate(z.strictObject({expectedVersion:z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative()),confirm:z.literal("true")}),queryInput(url));
            const result=await deleteHousehold(token,wid,hid,q.expectedVersion);response=successResponse(result,{requestId,status:result.completed?200:202});
          }else{
            if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");
            const body=await readJson(request);
            if(fid){const result=await setHouseholdInvitation(token,wid,hid,fid,validate(eligibilitySchema,body));response=successResponse(result.item,{requestId,status:result.created?201:200});}
            else if(hid)response=successResponse(await editHousehold(token,wid,hid,validate(householdPatchSchema,body)),{requestId});
            else{const result=await createHousehold(token,wid,validate(creationKeySchema,request.headers.get("idempotency-key")),validate(householdCreateSchema,body));response=successResponse(result.item,{requestId,status:result.replayed?200:201});}
          }
        }
        for(const [name,value]of Object.entries(rateHeaders))response.headers.set(name,value);
        return response;
      }
      const vendorRoute=/^\/api\/weddings\/([a-f0-9]{24})\/vendors(?:\/([a-f0-9]{24}))?$/i.exec(url.pathname);
      const vendorOptionsRoute=/^\/api\/weddings\/([a-f0-9]{24})\/vendor-options$/i.exec(url.pathname);
      if(vendorRoute||vendorOptionsRoute){
        const [,wid,vid]=(vendorRoute||vendorOptionsRoute)!;
        const allowed=vendorOptionsRoute?["GET"]:vid?["GET","PATCH","DELETE"]:["GET","POST"];
        if(!allowed.includes(request.method)){rateHeaders.Allow=allowed.join(", ");throw new ApiError(405,"METHOD_NOT_ALLOWED","Unsupported method.");}
        const token=readSessionCookie(request);
        if(request.method==="GET"){
          await requireEmptyBody(request);
          if(vendorOptionsRoute){const q=validate(vendorOptionsSchema,queryInput(url));response=successResponse(await vendorFunctionOptions(token,wid,q.cursor),{requestId});}
          else if(vid){if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");response=successResponse(await readVendor(token,wid,vid),{requestId});}
          else response=successResponse(await listVendors(token,wid,validate(vendorListSchema,queryInput(url))),{requestId});
        }else{
          validateOrigin(request);
          if(request.method==="DELETE"){
            await requireEmptyBody(request);
            const q=validate(z.strictObject({expectedVersion:z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative())}),queryInput(url));
            await deleteVendor(token,wid,vid,q.expectedVersion);
            response=new Response(null,{status:204,headers:{"Cache-Control":"private, no-store","X-Request-Id":requestId}});
          }else{
            if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");
            const body=await readJson(request);
            if(vid)response=successResponse(await editVendor(token,wid,vid,validate(vendorPatchSchema,body)),{requestId});
            else{const result=await createVendor(token,wid,validate(creationKeySchema,request.headers.get("idempotency-key")),validate(vendorCreateSchema,body));response=successResponse(result.item,{requestId,status:result.replayed?200:201});}
          }
        }
        for(const [name,value]of Object.entries(rateHeaders))response.headers.set(name,value);
        return response;
      }
      const taskRoute=/^\/api\/weddings\/([a-f0-9]{24})\/tasks(?:\/([a-f0-9]{24}))?$/i.exec(url.pathname);
      const optionsRoute=/^\/api\/weddings\/([a-f0-9]{24})\/task-options$/i.exec(url.pathname);
      if(taskRoute||optionsRoute){
        const [,wid,tid]=(taskRoute||optionsRoute)!;
        const allowed=optionsRoute?["GET"]:tid?["GET","PATCH","DELETE"]:["GET","POST"];
        if(!allowed.includes(request.method)){rateHeaders.Allow=allowed.join(", ");throw new ApiError(405,"METHOD_NOT_ALLOWED","Unsupported method.");}
        const token=readSessionCookie(request);
        if(request.method==="GET"){
          await requireEmptyBody(request);
          if(optionsRoute){const q=validate(optionQuerySchema,queryInput(url));response=successResponse(await taskOptions(token,wid,q.kind,q.cursor),{requestId});}
          else if(tid){if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");response=successResponse(await readTask(token,wid,tid),{requestId});}
          else response=successResponse(await listTasks(token,wid,validate(taskListSchema,queryInput(url))),{requestId});
        }else{
          validateOrigin(request);
          if(request.method==="DELETE"){
            await requireEmptyBody(request);
            const q=validate(z.strictObject({expectedVersion:z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative())}),queryInput(url));
            await deleteTask(token,wid,tid,q.expectedVersion);
            response=new Response(null,{status:204,headers:{"Cache-Control":"private, no-store","X-Request-Id":requestId}});
          }else{
            if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");
            const body=await readJson(request);
            if(tid)response=successResponse(await editTask(token,wid,tid,validate(taskPatchSchema,body)),{requestId});
            else{const result=await createTask(token,wid,validate(creationKeySchema,request.headers.get("idempotency-key")),validate(taskCreateSchema,body));response=successResponse(result.item,{requestId,status:result.replayed?200:201});}
          }
        }
        for(const [name,value] of Object.entries(rateHeaders))response.headers.set(name,value);
        return response;
      }
      const deletionRoute = /^\/api\/weddings\/([a-f0-9]{24})\/deletions\/(preview|continue)$/i.exec(url.pathname);
      if (deletionRoute) {
        const [,wid,action]=deletionRoute;
        if(request.method!==(action==="preview"?"GET":"POST"))throw new ApiError(405,"METHOD_NOT_ALLOWED","Unsupported method.");
        if(action==="preview")await requireEmptyBody(request);else validateOrigin(request);
        if(action==="continue"&&url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");
        const data=validate(z.strictObject({resourceType:z.enum(["FUNCTION","HOUSEHOLD","PHOTO","ALBUM"]),resourceId:z.string().regex(/^[a-f0-9]{24}$/i)}),action==="preview"?queryInput(url):await readJson(request));
        const result=data.resourceType==="ALBUM"||data.resourceType==="PHOTO"?(action==="preview"?await gallery.deletionPreview(readSessionCookie(request),wid,data.resourceType,data.resourceId):data.resourceType==="ALBUM"?await gallery.continueAlbumDeletion(readSessionCookie(request),wid,data.resourceId):await gallery.cleanupPhoto(readSessionCookie(request),wid,data.resourceId)):data.resourceType==="HOUSEHOLD"?(action==="preview"?await householdDeletionPreview(readSessionCookie(request),wid,data.resourceId):await continueHouseholdDeletion(readSessionCookie(request),wid,data.resourceId)):(action==="preview"?await deletionPreview(readSessionCookie(request),wid,data.resourceId):await continueDeletion(readSessionCookie(request),wid,data.resourceId));
        response=successResponse(result,{requestId,status:"completed" in result&&!result.completed?202:200});
        for(const [name,value]of Object.entries(rateHeaders))response.headers.set(name,value);
        return response;
      }
      const functionRoute = /^\/api\/weddings\/([a-f0-9]{24})\/functions(?:\/([a-f0-9]{24}))?$/i.exec(url.pathname);
      const notificationRoute = /^\/api\/weddings\/([a-f0-9]{24})\/notifications(?:\/([a-f0-9]{24})\/read)?$/i.exec(url.pathname);
      if (functionRoute || notificationRoute) {
        const [, wid, fid] = (functionRoute || notificationRoute)!;
        const allowed = notificationRoute ? fid ? ["PUT"] : ["GET"] : fid ? ["GET", "PATCH", "DELETE"] : ["GET", "POST"];
        if (!allowed.includes(request.method)) { rateHeaders.Allow = allowed.join(", "); throw new ApiError(405,"METHOD_NOT_ALLOWED","This request method is not supported."); }
        const token = readSessionCookie(request);
        if (request.method !== "GET") validateOrigin(request);
        if (notificationRoute) {
          if (url.search) throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");
          if (fid) validate(z.strictObject({read:z.literal(true)}),await readJson(request)); else await requireEmptyBody(request);
          response = successResponse(await notifications(token,wid,fid),{requestId});
        } else if (request.method === "GET") {
          await requireEmptyBody(request);
          const query=validate(z.strictObject({status:z.enum(["SCHEDULED","CANCELLED"]).optional(),cursor:z.string().max(150).optional()}),queryInput(url));
          if (fid && url.search) throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");
          response=successResponse(fid?await readFunction(token,wid,fid):await listFunctions(token,wid,query.status,query.cursor),{requestId});
        } else if(request.method === "DELETE") {
          await requireEmptyBody(request);
          const query=validate(z.strictObject({expectedVersion:z.coerce.number().int().nonnegative(),confirm:z.literal("true")}),queryInput(url));
          response=successResponse(await deleteFunction(token,wid,fid,query.expectedVersion),{requestId,status:202});
        } else {
          if(url.search)throw new ApiError(422,"VALIDATION_FAILED","Unsupported query.");
          const body=await readJson(request);
          if(fid)response=successResponse(await editFunction(token,wid,fid,validate(functionEditSchema,body)),{requestId});
          else {const result=await createFunction(token,wid,validate(creationKeySchema,request.headers.get("idempotency-key")),validate(functionInputSchema,body));response=successResponse(result.item,{requestId,status:result.replayed?200:201});}
        }
        for(const [name,value] of Object.entries(rateHeaders))response.headers.set(name,value);
        return response;
      }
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

import "server-only";
import { createHash } from "node:crypto";
import mongoose, { Types, type ClientSession } from "mongoose";
import { accessDatabase, databaseOperation, unavailable } from "../../lib/db/access.ts";
import { ApiError } from "../../lib/http/errors.ts";
import { readWeddingContext } from "../weddings/read-service.ts";
import { creationKeySchema } from "../weddings/schemas.ts";
import { functionInputSchema, functionEditSchema, type FunctionDTO, type FunctionInput } from "./schemas.ts";
import { functionsIndexPlan } from "../../lib/db/access-indexes.ts";

type Record = Omit<FunctionInput, "startsAt" | "endsAt"> & {startsAt: Date; endsAt: Date | null} & { _id: Types.ObjectId; weddingId: Types.ObjectId; status: "SCHEDULED" | "CANCELLED"; version: number; createdAt: Date; updatedAt: Date };
const missing = () => new ApiError(404, "RESOURCE_NOT_FOUND", "Function not found.");
const conflict = () => new ApiError(409, "VERSION_CONFLICT", "This function changed. Load the latest details before saving again.");
function normal(r: Record) { return {...r,startsAt:new Date(r.startsAt).toISOString(),endsAt:r.endsAt?new Date(r.endsAt).toISOString():null}; }
function stored(data: FunctionInput) { return {...data,startsAt:new Date(data.startsAt),endsAt:data.endsAt?new Date(data.endsAt):null}; }
function dto(input: Record | ReturnType<typeof normal>): FunctionDTO { const r={...input,startsAt:new Date(input.startsAt).toISOString(),endsAt:input.endsAt?new Date(input.endsAt).toISOString():null}; return { id: String(r._id), name:r.name, startsAt:r.startsAt, endsAt:r.endsAt, venue:r.venue, dressCode:r.dressCode, guestInstructions:r.guestInstructions, internalNotes:r.internalNotes, streamUrl:r.streamUrl, status:r.status, version:r.version }; }
async function context(token: string | undefined, weddingId: string) {
  const c = await readWeddingContext(token, weddingId); const db = await accessDatabase();
  await databaseOperation(async () => { for (const plan of functionsIndexPlan) { const indexes = await db.collection(plan.collection).indexes(); if(plan.collection==="functionCreations" && indexes.some(i=>i.expireAfterSeconds!==undefined))throw unavailable(); for (const expected of plan.indexes) if (!indexes.some(i => JSON.stringify(i.key) === JSON.stringify(expected.key) && (!expected.unique || i.unique) && !i.sparse && i.expireAfterSeconds === undefined)) throw unavailable(); } });
  return { ...c, db, wid: new Types.ObjectId(weddingId), uid: new Types.ObjectId(c.user.id) };
}
async function guard(c: Awaited<ReturnType<typeof context>>, session: ClientSession) {
  const member = await c.db.collection("memberships").updateOne({ weddingId:c.wid, userId:c.uid, status:"ACTIVE", role:{$in:["ADMIN","ORGANISER"]} }, {$inc:{version:1}}, {session});
  if (!member.matchedCount) throw missing();
  const wedding = await c.db.collection("weddings").updateOne({_id:c.wid, status:{$in:["DRAFT","ACTIVE"]}}, {$inc:{invitationContentVersion:1}}, {session});
  if (!wedding.matchedCount) throw missing();
}
function objectId(value: string) { if (!/^[a-f0-9]{24}$/i.test(value)) throw missing(); return new Types.ObjectId(value); }
export async function listFunctions(token: string | undefined, weddingId: string, status?: string, after?: string) {
  const c = await context(token, weddingId);
  // Cursor is a validated time/id pair. Tenant scope always comes from current membership.
  let cursor = {};
  if (after) { const [date,id,...extra] = after.split("~"); if (extra.length || !/^\d{4}-\d{2}-\d{2}T/.test(date) || !Number.isFinite(Date.parse(date))) throw new ApiError(422,"VALIDATION_FAILED","Invalid function cursor."); const oid=objectId(id); cursor={$or:[{startsAt:{$gt:new Date(date)}},{startsAt:new Date(date),_id:{$gt:oid}}]}; }
  if (status && !["SCHEDULED","CANCELLED"].includes(status)) throw new ApiError(422,"VALIDATION_FAILED","Invalid function status.");
  return databaseOperation(async () => { const rows=await c.db.collection<Record>("functions").find({weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]},...(status?{status:status as "SCHEDULED"|"CANCELLED"}:{}),...cursor}).sort({startsAt:1,_id:1}).limit(26).toArray(); const page=rows.slice(0,25); const last=page.at(-1); return {items:page.map(dto),deleting:(await c.db.collection("functions").find({weddingId:c.wid,status:"DELETING"},{projection:{_id:1,name:1}}).limit(25).toArray()).map(r=>({id:String(r._id),name:String(r.name)})),nextCursor:rows.length>25 && last?`${new Date(last.startsAt).toISOString()}~${last._id}`:null}; });
}
export async function readFunction(token: string | undefined, weddingId: string, id: string) {
  const c=await context(token,weddingId); const r=await databaseOperation(()=>c.db.collection<Record>("functions").findOne({_id:objectId(id),weddingId:c.wid})); if(!r || !["SCHEDULED","CANCELLED"].includes(r.status))throw missing();return dto(r);
}
export async function createFunction(token: string | undefined, weddingId: string, key: string, input: FunctionInput) {
  const c=await context(token,weddingId);const requestId=creationKeySchema.parse(key);const data=functionInputSchema.parse(input);const fingerprint=createHash("sha256").update(JSON.stringify(data)).digest("hex");
  return databaseOperation(async()=>{ for(let attempt=0;;attempt++){try{return await mongoose.connection.transaction(async session=>{
    await guard(c,session);
    const receipt=await c.db.collection("functionCreations").findOne({weddingId:c.wid,createdBy:c.uid,requestId},{session});
    if(receipt){if(receipt.fingerprint!==fingerprint)throw new ApiError(409,"IDEMPOTENCY_KEY_REUSED","This request ID was already used with different details."); const r=await c.db.collection<Record>("functions").findOne({_id:receipt.functionId,weddingId:c.wid},{session});if(!r || !["SCHEDULED","CANCELLED"].includes(r.status))throw missing();return {item:dto(r),replayed:true};}
    const now=new Date(); const r:Record={...stored(data),_id:new Types.ObjectId(),weddingId:c.wid,status:"SCHEDULED",version:0,createdAt:now,updatedAt:now};
    await c.db.collection("functions").insertOne({...r,...stored(data),createdBy:c.uid,updatedBy:c.uid,schemaVersion:1},{session});
    await c.db.collection("functionCreations").insertOne({weddingId:c.wid,createdBy:c.uid,requestId,fingerprint,functionId:r._id,createdAt:now},{session});
    return {item:dto(r),replayed:false};
  });}catch(error){if(attempt<2 && (error as {code?:number}).code===11000)continue;throw error;}} });
}
export async function editFunction(token: string|undefined,weddingId:string,id:string,input:unknown){
  const c=await context(token,weddingId);const patch=functionEditSchema.parse(input);const fid=objectId(id);
  return databaseOperation(()=>mongoose.connection.transaction(async session=>{
    await guard(c,session);const saved=await c.db.collection<Record>("functions").findOne({_id:fid,weddingId:c.wid},{session});if(!saved || !["SCHEDULED","CANCELLED"].includes(saved.status))throw missing();const old=normal(saved);if(old.version!==patch.expectedVersion)throw conflict();
    const {expectedVersion: requestedVersion,status:requestedStatus,...patchFields}=patch;
    const original=Object.fromEntries(Object.keys(functionInputSchema.shape).map(key=>[key,old[key as keyof typeof old]]));
    const candidate=functionInputSchema.safeParse({...original,...patchFields});
    if(!candidate.success)throw new ApiError(422,"VALIDATION_FAILED",candidate.error.issues.map(i=>i.message).join(" "));
    const data={...candidate.data,status:requestedStatus??old.status,expectedVersion:requestedVersion};
    const {expectedVersion,...fields}=data; const next={...old,...fields,version:expectedVersion+1,updatedAt:new Date()};
    await c.db.collection("functions").updateOne({_id:fid,weddingId:c.wid,version:expectedVersion},{$set:{...fields,...stored(fields),updatedAt:next.updatedAt,updatedBy:c.uid},$inc:{version:1}},{session});
    const cancelled=old.status!==fields.status && fields.status==="CANCELLED";
    if(cancelled || old.startsAt!==fields.startsAt || old.endsAt!==fields.endsAt || JSON.stringify(old.venue)!==JSON.stringify(fields.venue)){
      const members=await c.db.collection("memberships").find({weddingId:c.wid,status:"ACTIVE",userId:{$ne:c.uid},role:{$in:["ADMIN","ORGANISER"]}},{session}).toArray();
      for(const m of members)await c.db.collection("notifications").insertOne({weddingId:c.wid,recipientUserId:m.userId,type:cancelled?"FUNCTION_CANCELLED":"FUNCTION_CHANGED",targetType:"FUNCTION",targetId:fid,targetVersion:next.version,title:cancelled?"Function cancelled":"Function updated",message:fields.name,deduplicationKey:`function/${fid}/${next.version}`,readAt:null,createdAt:new Date()},{session});
    }
    return dto(next);
  }));
}
export async function deletionPreview(token:string|undefined,weddingId:string,id:string){
 const c=await context(token,weddingId),fid=objectId(id);return databaseOperation(async()=>{const item=await c.db.collection("functions").findOne({_id:fid,weddingId:c.wid});if(!item)throw missing();return {tasks:await c.db.collection("tasks").countDocuments({weddingId:c.wid,functionId:fid}),vendors:await c.db.collection("vendors").countDocuments({weddingId:c.wid,functionIds:fid}),invitations:await c.db.collection("householdFunctions").countDocuments({weddingId:c.wid,functionId:fid})};});
}
export async function deleteFunction(token:string|undefined,weddingId:string,id:string,version:number){
 const c=await context(token,weddingId),fid=objectId(id);
 await databaseOperation(()=>mongoose.connection.transaction(async session=>{await guard(c,session);const old=await c.db.collection("functions").findOne({_id:fid,weddingId:c.wid},{session});if(!old)throw missing();if(old.status!=="DELETING"){if(old.version!==version)throw conflict();await c.db.collection("functions").updateOne({_id:fid,weddingId:c.wid,version},{$set:{status:"DELETING",updatedAt:new Date()},$inc:{version:1}},{session});}}));
 return continueDeletion(token,weddingId,id);
}
export async function continueDeletion(token:string|undefined,weddingId:string,id:string){
 const c=await context(token,weddingId),fid=objectId(id);
 return databaseOperation(()=>mongoose.connection.transaction(async session=>{await guard(c,session);const item=await c.db.collection("functions").findOne({_id:fid,weddingId:c.wid},{session});
 if(!item) return {resourceType:"FUNCTION",resourceId:id,state:"DELETED",phase:"COMPLETE",completed:true,continuationRequired:false,errorCode:null};
 if(item.status!=="DELETING")throw new ApiError(409,"RESOURCE_NOT_DELETING","Confirm deletion first.");
 for(const collection of ["tasks","vendors","albums","householdFunctions"]){const filter=collection==="vendors"?{weddingId:c.wid,functionIds:fid}:{weddingId:c.wid,functionId:fid};const rows=await c.db.collection(collection).find(filter,{session,projection:{_id:1,...(collection==="householdFunctions"?{householdId:1}:{})}}).limit(100).toArray();if(rows.length){const scope={weddingId:c.wid,_id:{$in:rows.map(r=>r._id)}};if(collection==="householdFunctions"){const householdIds=rows.map(r=>r.householdId).filter(id=>id instanceof Types.ObjectId);if(householdIds.length)await c.db.collection("households").updateMany({weddingId:c.wid,_id:{$in:householdIds}},{$inc:{version:1},$set:{updatedAt:new Date()}},{session});await c.db.collection(collection).deleteMany(scope,{session});}else if(collection==="vendors")await c.db.collection<{weddingId:Types.ObjectId;functionIds:Types.ObjectId[];version:number}>(collection).updateMany(scope,{$pull:{functionIds:fid},$inc:{version:1}},{session});else await c.db.collection(collection).updateMany(scope,{$set:{functionId:null},$inc:{version:1}},{session});return {resourceType:"FUNCTION",resourceId:id,state:"DELETING",phase:collection,completed:false,continuationRequired:true,errorCode:null};}}
 await c.db.collection("functions").deleteOne({_id:fid,weddingId:c.wid,status:"DELETING"},{session});return {resourceType:"FUNCTION",resourceId:id,state:"DELETED",phase:"COMPLETE",completed:true,continuationRequired:false,errorCode:null};
 }));
}
export async function notifications(token:string|undefined,weddingId:string,readId?:string){
  const c=await context(token,weddingId);const scope={weddingId:c.wid,recipientUserId:c.uid};return databaseOperation(async()=>{
    if(readId)await c.db.collection("notifications").updateOne({...scope,_id:objectId(readId),readAt:null},{$set:{readAt:new Date()}});
    const rows=await c.db.collection("notifications").find(scope).sort({createdAt:-1,_id:-1}).limit(25).toArray();
    return {items:rows.map(r=>({id:String(r._id),title:r.title,message:r.message,targetId:String(r.targetId),targetType:r.targetType==="TASK"?"TASK":"FUNCTION",read:Boolean(r.readAt)})),unreadCount:await c.db.collection("notifications").countDocuments({...scope,readAt:null})};
  });
}

export async function upcomingFunctions(token:string|undefined,weddingId:string){
 const c=await context(token,weddingId);return databaseOperation(async()=>{const items=await c.db.collection<Record>("functions").find({weddingId:c.wid,status:"SCHEDULED",startsAt:{$gte:new Date()}}).sort({startsAt:1,_id:1}).limit(3).toArray();return {items:items.map(dto),unreadCount:await c.db.collection("notifications").countDocuments({weddingId:c.wid,recipientUserId:c.uid,readAt:null})};});
}

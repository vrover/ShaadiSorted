import "server-only";
import mongoose,{Types,type ClientSession,type mongo} from "mongoose";
import {createHash} from "node:crypto";
import {accessDatabase,databaseOperation,unavailable} from "../../lib/db/access.ts";
import {householdsIndexPlan} from "../../lib/db/access-indexes.ts";
import {newHouseholdToken} from "../../lib/security/guest-token.ts";
import {ApiError} from "../../lib/http/errors.ts";
import {readWeddingContext} from "../weddings/read-service.ts";
import {creationKeySchema} from "../weddings/schemas.ts";
import {householdFields,householdCreateSchema,householdPatchSchema,householdListSchema,eligibilitySchema,type HouseholdFields,type HouseholdDTO,type HouseholdQuery,type FunctionChoice} from "./schemas.ts";

type HouseholdRecord=HouseholdFields&{_id:Types.ObjectId;weddingId:Types.ObjectId;status:"ACTIVE"|"DELETING";version:number;contactVersion:number;createdAt:Date;updatedAt:Date};
type Invitation={_id:Types.ObjectId;weddingId:Types.ObjectId;householdId:Types.ObjectId;functionId:Types.ObjectId;invited:boolean;version:number;response:string;accompanyingCount:number;respondedAt:Date|null;respondedBy:unknown};
const missing=()=>new ApiError(404,"RESOURCE_NOT_FOUND","Household not found.");
const conflict=()=>new ApiError(409,"VERSION_CONFLICT","This household or its invitations changed. Load the latest details before saving again.");
function oid(v:string){if(!/^[a-f0-9]{24}$/i.test(v))throw missing();return new Types.ObjectId(v);}
function fields(r:HouseholdRecord):HouseholdFields{return {displayName:r.displayName,primaryContactName:r.primaryContactName,email:r.email,phone:r.phone,group:r.group};}
function normalized(data:HouseholdFields){return {...data,displayNameNormalized:data.displayName.toLowerCase(),emailNormalized:data.email?.toLowerCase()||null};}
async function context(token:string|undefined,weddingId:string){
 const c=await readWeddingContext(token,weddingId),db=await accessDatabase();
 await databaseOperation(async()=>{for(const plan of householdsIndexPlan){const indexes=await db.collection(plan.collection).indexes();if(plan.collection==="householdCreations"&&indexes.some(i=>i.expireAfterSeconds!==undefined))throw unavailable();for(const expected of plan.indexes)if(!indexes.some(i=>JSON.stringify(i.key)===JSON.stringify(expected.key)&&JSON.stringify(i.partialFilterExpression)===JSON.stringify(expected.partialFilterExpression)&&(!expected.unique||i.unique)&&!i.sparse&&i.expireAfterSeconds===undefined))throw unavailable();}});
 return {...c,db,wid:oid(weddingId),uid:oid(c.user.id)};
}
type Context=Awaited<ReturnType<typeof context>>;
async function guard(c:Context,session:ClientSession){
 const member=await c.db.collection("memberships").updateOne({weddingId:c.wid,userId:c.uid,status:"ACTIVE",role:{$in:["ADMIN","ORGANISER"]}},{$currentDate:{updatedAt:true}},{session});if(!member.matchedCount)throw missing();
 const wedding=await c.db.collection("weddings").updateOne({_id:c.wid,status:{$in:["DRAFT","ACTIVE"]}},{$currentDate:{updatedAt:true}},{session});if(!wedding.matchedCount)throw missing();
}
async function active(c:Context,id:string,session?:ClientSession){const row=await c.db.collection<HouseholdRecord>("households").findOne({_id:oid(id),weddingId:c.wid,status:"ACTIVE"},{session});if(!row)throw missing();return row;}
async function functionCheck(c:Context,ids:string[],session:ClientSession){if(!ids.length)return;const count=await c.db.collection("functions").countDocuments({_id:{$in:ids.map(oid)},weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]}},{session});if(count!==ids.length)throw new ApiError(422,"INVALID_FUNCTION","Choose functions from this wedding that are not being deleted.");}
function newInvitation(c:Context,hid:Types.ObjectId,fid:Types.ObjectId):Invitation{return {_id:new Types.ObjectId(),weddingId:c.wid,householdId:hid,functionId:fid,invited:true,response:"AWAITING",accompanyingCount:0,respondedAt:null,respondedBy:null,version:0};}
async function project(c:Context,rows:HouseholdRecord[]):Promise<HouseholdDTO[]>{
 const pairs=await c.db.collection<Invitation>("householdFunctions").find({weddingId:c.wid,householdId:{$in:rows.map(r=>r._id)},invited:true}).limit(rows.length*100).toArray();
 const fs=await c.db.collection("functions").find({_id:{$in:pairs.map(p=>p.functionId)},weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]}},{projection:{name:1,status:1}}).toArray();
 return rows.map(r=>({...fields(r),id:String(r._id),version:r.version,functions:pairs.filter(p=>String(p.householdId)===String(r._id)).flatMap(p=>{const f=fs.find(f=>String(f._id)===String(p.functionId));return f?[{id:String(f._id),label:`${f.name}${f.status==="CANCELLED"?" (Cancelled)":""}`,invited:true,version:p.version}]:[];})}));
}
/** This slice never sends. Future send reservations must be reconciled before invalidation. */
async function invalidateUnsent(c:Context,hid:Types.ObjectId,session:ClientSession){
 const scope={scope:"HOUSEHOLD",weddingId:c.wid,householdId:hid,status:{$in:["PENDING","FAILED","QUOTA_BLOCKED"]}};
 if(await c.db.collection("emailDeliveries").findOne({...scope,"quotaReservation.state":{$in:["RESERVED","UNCERTAIN"]}},{session,projection:{_id:1}}))throw unavailable();
 await c.db.collection("emailDeliveries").updateMany(scope,{$set:{status:"CANCELLED",cancelReason:"HOUSEHOLD_CHANGED",updatedAt:new Date()},$inc:{version:1}},{session});
}
export async function listHouseholds(token:string|undefined,weddingId:string,query:HouseholdQuery={}){
 const c=await context(token,weddingId),q=householdListSchema.parse(query);
 return databaseOperation(async()=>{
  const filter:mongo.Document={weddingId:c.wid,status:"ACTIVE"};if(q.cursor)filter._id={$gt:oid(q.cursor)};if(q.group)filter.group=q.group;if(q.ungrouped)filter.group=null;
  if(q.q){const pattern={$regex:q.q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),$options:"i"};filter.$or=[{displayName:pattern},{primaryContactName:pattern},{email:pattern},{phone:pattern}];}
  const pipeline:mongo.Document[]=[{$match:filter}];
  if(q.functionId){pipeline.push({$lookup:{from:"householdFunctions",let:{hid:"$_id"},pipeline:[{$match:{weddingId:c.wid,invited:true,...(q.functionId!=="none"?{functionId:oid(q.functionId)}:{}),$expr:{$eq:["$householdId","$$hid"]}}},{$lookup:{from:"functions",localField:"functionId",foreignField:"_id",pipeline:[{$match:{weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]}}}],as:"_function"}},{$match:{"_function.0":{$exists:true}}},{$limit:1}],as:"_eligibility"}},{$match:{"_eligibility.0":{$exists:q.functionId!=="none"}}});}
  pipeline.push({$sort:{_id:1}},{$limit:26});const rows=await c.db.collection<HouseholdRecord>("households").aggregate<HouseholdRecord>(pipeline).toArray();
  const deleting=await c.db.collection<HouseholdRecord>("households").find({weddingId:c.wid,status:"DELETING"},{projection:{displayName:1}}).sort({_id:1}).limit(25).toArray();
  return {items:await project(c,rows.slice(0,25)),nextCursor:rows.length>25?String(rows[24]._id):null,deleting:deleting.map(r=>({id:String(r._id),displayName:r.displayName}))};
 });
}
export async function readHousehold(token:string|undefined,weddingId:string,id:string){const c=await context(token,weddingId);return databaseOperation(async()=> (await project(c,[await active(c,id)]))[0]);}
export async function createHousehold(token:string|undefined,weddingId:string,key:string,input:unknown){
 const c=await context(token,weddingId),data=householdCreateSchema.parse(input),requestId=creationKeySchema.parse(key),fingerprint=createHash("sha256").update(JSON.stringify(data)).digest("hex");
 return databaseOperation(async()=>{let result:HouseholdRecord|undefined,replayed=false;
  for(let attempt=0;;attempt++){try{await mongoose.connection.transaction(async session=>{
   await guard(c,session);const receipt=await c.db.collection("householdCreations").findOne({weddingId:c.wid,createdBy:c.uid,requestId},{session});
   if(receipt){if(receipt.fingerprint!==fingerprint)throw new ApiError(409,"IDEMPOTENCY_KEY_REUSED","This request was used with different household details.");result=await active(c,String(receipt.householdId),session);replayed=true;return;}
   await functionCheck(c,data.invitedFunctionIds,session);const now=new Date(),hid=new Types.ObjectId(),linkId=new Types.ObjectId(),credential=newHouseholdToken(weddingId,String(hid),String(linkId));
   const {invitedFunctionIds:initialIds,...contacts}=data;void initialIds;const row:HouseholdRecord={...contacts,_id:hid,weddingId:c.wid,status:"ACTIVE",contactVersion:0,version:0,createdAt:now,updatedAt:now};
   await c.db.collection("households").insertOne({...row,...normalized(fields(row)),createdBy:c.uid,updatedBy:c.uid,schemaVersion:1},{session});
   await c.db.collection("guestLinks").insertOne({_id:linkId,weddingId:c.wid,householdId:hid,scope:"HOUSEHOLD",...credential,status:"ACTIVE",generation:1,replacesLinkId:null,revokedAt:null,createdBy:c.uid,schemaVersion:1,createdAt:now,updatedAt:now},{session});
   for(const fid of data.invitedFunctionIds)await c.db.collection("householdFunctions").insertOne(newInvitation(c,hid,oid(fid)),{session});
   await c.db.collection("householdCreations").insertOne({weddingId:c.wid,createdBy:c.uid,requestId,fingerprint,householdId:hid,createdAt:now},{session});result=row;replayed=false;
  });break;}catch(e){if(attempt<2&&(e as {code?:number}).code===11000)continue;throw e;}}
  return {item:(await project(c,[result!]))[0],replayed};
 });
}
export async function editHousehold(token:string|undefined,weddingId:string,id:string,input:unknown){
 const c=await context(token,weddingId),patch=householdPatchSchema.parse(input);let next:HouseholdRecord|undefined;
 return databaseOperation(async()=>{await mongoose.connection.transaction(async session=>{await guard(c,session);const old=await active(c,id,session);if(old.version!==patch.expectedVersion)throw conflict();
  const {expectedVersion,...changes}=patch,data=householdFields.parse({...fields(old),...changes}),contactChanged=data.primaryContactName!==old.primaryContactName||data.email!==old.email||data.phone!==old.phone||data.displayName!==old.displayName;
  if(contactChanged)await invalidateUnsent(c,old._id,session);next={...old,...data,version:expectedVersion+1,contactVersion:old.contactVersion+(contactChanged?1:0),updatedAt:new Date()};
  await c.db.collection("households").updateOne({_id:old._id,weddingId:c.wid,status:"ACTIVE",version:expectedVersion},{$set:{...normalized(data),updatedAt:next.updatedAt,updatedBy:c.uid},$inc:{version:1,contactVersion:contactChanged?1:0}},{session});
 });return (await project(c,[next!]))[0];});
}
export async function setHouseholdInvitation(token:string|undefined,weddingId:string,id:string,functionId:string,input:unknown){
 const c=await context(token,weddingId),data=eligibilitySchema.parse(input),fid=oid(functionId);let result:Invitation|undefined,isNew=false,householdVersion=0;
 return databaseOperation(async()=>{await mongoose.connection.transaction(async session=>{await guard(c,session);const household=await active(c,id,session);await functionCheck(c,[functionId],session);
  const old=await c.db.collection<Invitation>("householdFunctions").findOne({weddingId:c.wid,householdId:household._id,functionId:fid},{session});isNew=!old;
  if(old?data.expectedVersion!==old.version:data.expectedVersion!==null)throw conflict();
  if(data.invited&&!old?.invited){const count=await c.db.collection("householdFunctions").countDocuments({weddingId:c.wid,householdId:household._id,invited:true},{session});if(count>=100)throw new ApiError(422,"INVITATION_LIMIT","Choose no more than 100 invited functions.");}
  await invalidateUnsent(c,household._id,session);householdVersion=household.version+1;await c.db.collection("households").updateOne({_id:household._id,weddingId:c.wid,status:"ACTIVE"},{$inc:{version:1},$set:{updatedAt:new Date(),updatedBy:c.uid}},{session});
  if(!old){result=newInvitation(c,household._id,fid);await c.db.collection("householdFunctions").insertOne(result,{session});}
  else{const reset=data.invited&&!old.invited;result={...old,invited:data.invited,version:old.version+1,...(reset?{response:"AWAITING",accompanyingCount:0,respondedAt:null,respondedBy:null}:{})};await c.db.collection("householdFunctions").updateOne({_id:old._id,weddingId:c.wid,version:old.version},{$set:{invited:result.invited,...(reset?{response:"AWAITING",accompanyingCount:0,respondedAt:null,respondedBy:null}:{})},$inc:{version:1}},{session});}
 });return {item:{functionId,invited:result!.invited,version:result!.version,householdVersion},created:isNew};});
}
export async function householdOptions(token:string|undefined,weddingId:string,kind:"functions"|"groups",cursor?:string,householdId?:string){
 const c=await context(token,weddingId);return databaseOperation(async()=>{
  if(householdId)await active(c,householdId);
  if(kind==="groups"){
   const rows=await c.db.collection("households").aggregate<{_id:string}>([{$match:{weddingId:c.wid,status:"ACTIVE",group:{$type:"string",...(cursor?{$gt:cursor}:{})}}},{$group:{_id:"$group"}},{$sort:{_id:1}},{$limit:51}]).toArray();return {items:rows.slice(0,50).map(g=>({id:g._id,label:g._id,invited:false,version:null})),nextCursor:rows.length>50?rows[49]._id:null};
  }
  const rows=await c.db.collection("functions").find({weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]},...(cursor?{_id:{$gt:oid(cursor)}}:{})},{projection:{name:1,status:1}}).sort({_id:1}).limit(51).toArray();
  const pairs=householdId?await c.db.collection<Invitation>("householdFunctions").find({weddingId:c.wid,householdId:oid(householdId),functionId:{$in:rows.slice(0,50).map(f=>f._id)}}).toArray():[];
  return {items:rows.slice(0,50).map(f=>{const p=pairs.find(p=>String(p.functionId)===String(f._id));return {id:String(f._id),label:`${f.name}${f.status==="CANCELLED"?" (Cancelled)":""}`,invited:p?.invited||false,version:p?.version??null} satisfies FunctionChoice;}),nextCursor:rows.length>50?String(rows[49]._id):null};
 });
}
function deletion(id:string,phase:string,completed=false){return {resourceType:"HOUSEHOLD",resourceId:id,state:completed?"DELETED":"DELETING",phase,completed,continuationRequired:!completed,errorCode:phase==="EMAIL_RECONCILIATION"?"RECONCILIATION_REQUIRED":null};}
export async function householdDeletionPreview(token:string|undefined,weddingId:string,id:string){const c=await context(token,weddingId);return databaseOperation(async()=>{await active(c,id);return {invitations:await c.db.collection("householdFunctions").countDocuments({weddingId:c.wid,householdId:oid(id)}),effects:"Remove household and function invitations; preserve functions, tasks and vendors."};});}
export async function deleteHousehold(token:string|undefined,weddingId:string,id:string,version:number){
 const c=await context(token,weddingId);await databaseOperation(()=>mongoose.connection.transaction(async session=>{await guard(c,session);const old=await c.db.collection<HouseholdRecord>("households").findOne({_id:oid(id),weddingId:c.wid},{session});if(!old)throw missing();if(old.status!=="DELETING"){if(old.version!==version)throw conflict();await c.db.collection("households").updateOne({_id:old._id,weddingId:c.wid,version},{$set:{status:"DELETING",updatedAt:new Date()},$inc:{version:1}},{session});}
  await c.db.collection("guestLinks").updateMany({weddingId:c.wid,householdId:old._id,scope:"HOUSEHOLD",status:"ACTIVE"},{$set:{status:"REVOKED",revokedAt:new Date()},$unset:{tokenEncrypted:""}},{session});
 }));return continueHouseholdDeletion(token,weddingId,id);
}
export async function continueHouseholdDeletion(token:string|undefined,weddingId:string,id:string){
 const c=await context(token,weddingId),hid=oid(id);return databaseOperation(()=>mongoose.connection.transaction(async session=>{await guard(c,session);const old=await c.db.collection<HouseholdRecord>("households").findOne({_id:hid,weddingId:c.wid},{session});if(!old)return deletion(id,"COMPLETE",true);if(old.status!=="DELETING")throw new ApiError(409,"RESOURCE_NOT_DELETING","Confirm deletion first.");
  const mailScope={scope:"HOUSEHOLD",weddingId:c.wid,householdId:hid};
  if(await c.db.collection("emailDeliveries").findOne({...mailScope,$or:[{status:{$in:["SENDING","UNKNOWN"]}},{"quotaReservation.state":{$in:["RESERVED","UNCERTAIN"]}}]},{session,projection:{_id:1}}))return deletion(id,"EMAIL_RECONCILIATION");
  await invalidateUnsent(c,hid,session);
  const rows=await c.db.collection("householdFunctions").find({weddingId:c.wid,householdId:hid},{session,projection:{_id:1}}).limit(100).toArray();if(rows.length){await c.db.collection("householdFunctions").deleteMany({weddingId:c.wid,householdId:hid,_id:{$in:rows.map(r=>r._id)}},{session});return deletion(id,"INVITATIONS");}
  await c.db.collection("households").deleteOne({_id:hid,weddingId:c.wid,status:"DELETING"},{session});return deletion(id,"COMPLETE",true);
 }));
}

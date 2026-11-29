import "server-only";
import mongoose,{Types,type ClientSession,type mongo} from "mongoose";
import {createHash} from "node:crypto";
import {accessDatabase,databaseOperation,unavailable} from "../../lib/db/access.ts";
import {vendorsIndexPlan} from "../../lib/db/access-indexes.ts";
import {ApiError} from "../../lib/http/errors.ts";
import {readWeddingContext} from "../weddings/read-service.ts";
import {creationKeySchema} from "../weddings/schemas.ts";
import {vendorCreateSchema,vendorPatchSchema,vendorListSchema,type VendorInput,type VendorDTO,type VendorQuery} from "./schemas.ts";

type VendorRecord=Omit<VendorInput,"functionIds">&{_id:Types.ObjectId;weddingId:Types.ObjectId;functionIds:Types.ObjectId[];version:number;createdAt:Date;updatedAt:Date};
const missing=()=>new ApiError(404,"RESOURCE_NOT_FOUND","Vendor not found.");
const conflict=()=>new ApiError(409,"VERSION_CONFLICT","This vendor changed. Load the latest details before saving again.");
function oid(value:string){if(!/^[a-f0-9]{24}$/i.test(value))throw missing();return new Types.ObjectId(value);}
function fields(r:VendorRecord):VendorInput{return {displayName:r.displayName,category:r.category,contactPerson:r.contactPerson,phone:r.phone,email:r.email,websiteUrl:r.websiteUrl,mapUrl:r.mapUrl,functionIds:r.functionIds.map(String),status:r.status,internalNotes:r.internalNotes};}
function stored(data:VendorInput){return {...data,functionIds:data.functionIds.map(oid)};}
async function context(token:string|undefined,weddingId:string){
 const c=await readWeddingContext(token,weddingId),db=await accessDatabase();
 await databaseOperation(async()=>{for(const plan of vendorsIndexPlan){const indexes=await db.collection(plan.collection).indexes();if(plan.collection==="vendorCreations"&&indexes.some(i=>i.expireAfterSeconds!==undefined))throw unavailable();for(const expected of plan.indexes)if(!indexes.some(i=>JSON.stringify(i.key)===JSON.stringify(expected.key)&&(!expected.unique||i.unique)&&!i.sparse&&!i.partialFilterExpression&&i.expireAfterSeconds===undefined))throw unavailable();}});
 return {...c,db,wid:oid(weddingId),uid:oid(c.user.id)};
}
type Context=Awaited<ReturnType<typeof context>>;
async function guard(c:Context,session:ClientSession){
 const member=await c.db.collection("memberships").updateOne({weddingId:c.wid,userId:c.uid,status:"ACTIVE",role:{$in:["ADMIN","ORGANISER"]}},{$currentDate:{updatedAt:true}},{session});if(!member.matchedCount)throw missing();
 // Serialize with function deletion and membership/wedding lifecycle changes.
 const wedding=await c.db.collection("weddings").updateOne({_id:c.wid,status:{$in:["DRAFT","ACTIVE"]}},{$currentDate:{updatedAt:true}},{session});if(!wedding.matchedCount)throw missing();
}
async function relationships(c:Context,data:VendorInput,session:ClientSession){
 if(!data.functionIds.length)return;
 const count=await c.db.collection("functions").countDocuments({_id:{$in:data.functionIds.map(oid)},weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]}},{session});
 if(count!==data.functionIds.length)throw new ApiError(422,"INVALID_FUNCTION","Choose functions from this wedding that are not being deleted.");
}
async function project(c:Context,rows:VendorRecord[]):Promise<VendorDTO[]>{
 const functions=await c.db.collection("functions").find({_id:{$in:rows.flatMap(r=>r.functionIds)},weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]}},{projection:{name:1,status:1}}).toArray();
 return rows.map(r=>({...fields(r),id:String(r._id),version:r.version,functions:r.functionIds.map(id=>{const f=functions.find(f=>String(f._id)===String(id));return {id:String(id),label:f?`${f.name}${f.status==="CANCELLED"?" (Cancelled)":""}`:"Function unavailable"};})}));
}
export async function listVendors(token:string|undefined,weddingId:string,query:VendorQuery={}){
 const c=await context(token,weddingId),q=vendorListSchema.parse(query);
 return databaseOperation(async()=>{
  const filter:mongo.Filter<VendorRecord>={weddingId:c.wid};if(q.cursor)filter._id={$gt:oid(q.cursor)};if(q.category)filter.category=q.category;if(q.status)filter.status=q.status;
  if(q.functionId)filter.functionIds=q.functionId==="none"?{$size:0}:oid(q.functionId);
  if(q.q){const pattern={$regex:q.q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),$options:"i"};filter.$or=[{displayName:pattern},{contactPerson:pattern},{email:pattern}];}
  const rows=await c.db.collection<VendorRecord>("vendors").find(filter).sort({_id:1}).limit(26).toArray();return {items:await project(c,rows.slice(0,25)),nextCursor:rows.length>25?String(rows[24]._id):null};
 });
}
export async function readVendor(token:string|undefined,weddingId:string,id:string){const c=await context(token,weddingId);return databaseOperation(async()=>{const r=await c.db.collection<VendorRecord>("vendors").findOne({_id:oid(id),weddingId:c.wid});if(!r)throw missing();return (await project(c,[r]))[0];});}
export async function createVendor(token:string|undefined,weddingId:string,key:string,input:unknown){
 const c=await context(token,weddingId),data=vendorCreateSchema.parse(input),requestId=creationKeySchema.parse(key),fingerprint=createHash("sha256").update(JSON.stringify(data)).digest("hex");
 return databaseOperation(async()=>{let result:VendorRecord|undefined,replayed=false;
  for(let attempt=0;;attempt++){try{await mongoose.connection.transaction(async session=>{
   await guard(c,session);const receipt=await c.db.collection("vendorCreations").findOne({weddingId:c.wid,createdBy:c.uid,requestId},{session});
   if(receipt){if(receipt.fingerprint!==fingerprint)throw new ApiError(409,"IDEMPOTENCY_KEY_REUSED","This request was used with different vendor details.");const old=await c.db.collection<VendorRecord>("vendors").findOne({_id:receipt.vendorId,weddingId:c.wid},{session});if(!old)throw missing();result=old;replayed=true;return;}
   await relationships(c,data,session);const now=new Date(),row:VendorRecord={...stored(data),_id:new Types.ObjectId(),weddingId:c.wid,version:0,createdAt:now,updatedAt:now};
   await c.db.collection("vendors").insertOne({...row,createdBy:c.uid,updatedBy:c.uid,schemaVersion:1},{session});
   await c.db.collection("vendorCreations").insertOne({weddingId:c.wid,createdBy:c.uid,requestId,fingerprint,vendorId:row._id,createdAt:now},{session});result=row;replayed=false;
  });break;}catch(e){if(attempt<2&&(e as {code?:number}).code===11000)continue;throw e;}}
  return {item:(await project(c,[result!]))[0],replayed};
 });
}
export async function editVendor(token:string|undefined,weddingId:string,id:string,input:unknown){
 const c=await context(token,weddingId),patch=vendorPatchSchema.parse(input);let next:VendorRecord|undefined;
 return databaseOperation(async()=>{await mongoose.connection.transaction(async session=>{
  await guard(c,session);const old=await c.db.collection<VendorRecord>("vendors").findOne({_id:oid(id),weddingId:c.wid},{session});if(!old)throw missing();if(old.version!==patch.expectedVersion)throw conflict();
  const {expectedVersion,...changes}=patch,data=vendorCreateSchema.parse({...fields(old),...changes});await relationships(c,data,session);next={...old,...stored(data),version:expectedVersion+1,updatedAt:new Date()};
  const changed=await c.db.collection("vendors").updateOne({_id:old._id,weddingId:c.wid,version:expectedVersion},{$set:{...stored(data),updatedBy:c.uid,updatedAt:next.updatedAt},$inc:{version:1}},{session});if(!changed.matchedCount)throw conflict();
 });return (await project(c,[next!]))[0];});
}
export async function deleteVendor(token:string|undefined,weddingId:string,id:string,version:number){
 const c=await context(token,weddingId);await databaseOperation(()=>mongoose.connection.transaction(async session=>{await guard(c,session);const old=await c.db.collection<VendorRecord>("vendors").findOne({_id:oid(id),weddingId:c.wid},{session});if(!old)throw missing();if(old.version!==version)throw conflict();await c.db.collection("vendors").deleteOne({_id:old._id,weddingId:c.wid,version},{session});}));
}
export async function vendorFunctionOptions(token:string|undefined,weddingId:string,cursor?:string){
 const c=await context(token,weddingId);return databaseOperation(async()=>{const rows=await c.db.collection("functions").find({weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]},...(cursor?{_id:{$gt:oid(cursor)}}:{})},{projection:{name:1,status:1}}).sort({_id:1}).limit(51).toArray();return {items:rows.slice(0,50).map(f=>({id:String(f._id),label:`${f.name}${f.status==="CANCELLED"?" (Cancelled)":""}`})),nextCursor:rows.length>50?String(rows[49]._id):null};});
}

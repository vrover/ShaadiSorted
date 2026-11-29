import "server-only";
import mongoose, {Types, type ClientSession, type mongo} from "mongoose";
import {createHash} from "node:crypto";
import {accessDatabase,databaseOperation,unavailable} from "../../lib/db/access.ts";
import {tasksIndexPlan,functionsIndexPlan} from "../../lib/db/access-indexes.ts";
import {ApiError} from "../../lib/http/errors.ts";
import {readWeddingContext} from "../weddings/read-service.ts";
import {creationKeySchema} from "../weddings/schemas.ts";
import {taskCreateSchema,taskPatchSchema,taskListSchema, type TaskDTO,type TaskInput,type TaskQuery} from "./schemas.ts";

type TaskRecord = Omit<TaskInput,"functionId"|"assigneeId"|"dueAt"> & {
  _id:Types.ObjectId; weddingId:Types.ObjectId; functionId:Types.ObjectId|null; assigneeId:Types.ObjectId|null;
  dueAt:Date|null; completedAt:Date|null; version:number; createdAt:Date; updatedAt:Date;
};
const missing=()=>new ApiError(404,"RESOURCE_NOT_FOUND","Task not found.");
const conflict=()=>new ApiError(409,"VERSION_CONFLICT","This task changed. Load the latest details before saving again.");
function oid(value:string){if(!/^[a-f0-9]{24}$/i.test(value))throw missing();return new Types.ObjectId(value);}
function fields(r:TaskRecord):TaskInput{return {title:r.title,description:r.description,functionId:r.functionId?String(r.functionId):null,assigneeId:r.assigneeId?String(r.assigneeId):null,dueAt:r.dueAt?.toISOString()??null,priority:r.priority,status:r.status};}
function stored(data:TaskInput){return {...data,functionId:data.functionId?oid(data.functionId):null,assigneeId:data.assigneeId?oid(data.assigneeId):null,dueAt:data.dueAt?new Date(data.dueAt):null};}
async function context(token:string|undefined,weddingId:string){
  const c=await readWeddingContext(token,weddingId),db=await accessDatabase();
  await databaseOperation(async()=>{for(const plan of [...tasksIndexPlan,...functionsIndexPlan.filter(p=>p.collection!=="functionCreations")]){const indexes=await db.collection(plan.collection).indexes();if(plan.collection==="taskCreations"&&indexes.some(i=>i.expireAfterSeconds!==undefined))throw unavailable();for(const expected of plan.indexes)if(!indexes.some(i=>JSON.stringify(i.key)===JSON.stringify(expected.key)&&(!expected.unique||i.unique)&&!i.sparse&&i.expireAfterSeconds===undefined))throw unavailable();}});
  return {...c,db,wid:oid(weddingId),uid:oid(c.user.id)};
}
type Context=Awaited<ReturnType<typeof context>>;
async function guard(c:Context,session:ClientSession){
  // Touch existing timestamps to serialize with removal without changing membership grant versions.
  const member=await c.db.collection("memberships").updateOne({weddingId:c.wid,userId:c.uid,status:"ACTIVE",role:{$in:["ADMIN","ORGANISER"]}},{$currentDate:{updatedAt:true}},{session});
  if(!member.matchedCount)throw missing();
  const wedding=await c.db.collection("weddings").updateOne({_id:c.wid,status:{$in:["DRAFT","ACTIVE"]}},{$currentDate:{updatedAt:true}},{session});
  if(!wedding.matchedCount)throw missing();
}
async function relationships(c:Context,data:TaskInput,old:TaskRecord|undefined,session:ClientSession){
  if(data.functionId && data.functionId!==old?.functionId?.toString()){
    const f=await c.db.collection("functions").findOne({_id:oid(data.functionId),weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]}},{session});
    if(!f)throw new ApiError(422,"INVALID_FUNCTION","Choose a function from this wedding.");
  }
  if(data.assigneeId && data.assigneeId!==old?.assigneeId?.toString()){
    if(!await c.db.collection("users").findOne({_id:oid(data.assigneeId),status:"ACTIVE"},{session,projection:{_id:1}}))throw new ApiError(422,"INVALID_ASSIGNEE","Choose a current member of this wedding.");
    const m=await c.db.collection("memberships").updateOne({weddingId:c.wid,userId:oid(data.assigneeId),status:"ACTIVE",role:{$in:["ADMIN","ORGANISER"]}},{$currentDate:{updatedAt:true}},{session});
    if(!m.matchedCount)throw new ApiError(422,"INVALID_ASSIGNEE","Choose a current member of this wedding.");
  }
}
async function project(c:Context,rows:TaskRecord[]):Promise<TaskDTO[]>{
  const ids=rows.flatMap(r=>r.assigneeId?[r.assigneeId]:[]);
  const members=await c.db.collection("memberships").find({weddingId:c.wid,userId:{$in:ids}},{projection:{userId:1,status:1,role:1}}).toArray();
  const users=await c.db.collection("users").find({_id:{$in:members.map(m=>m.userId)}},{projection:{displayName:1,status:1}}).toArray();
  const functions=await c.db.collection("functions").find({weddingId:c.wid,_id:{$in:rows.flatMap(r=>r.functionId?[r.functionId]:[])},status:{$in:["SCHEDULED","CANCELLED"]}},{projection:{name:1}}).toArray();
  const now=Date.now();
  return rows.map(r=>{const member=members.find(m=>String(m.userId)===String(r.assigneeId));const user=users.find(u=>String(u._id)===String(r.assigneeId));return {...fields(r),id:String(r._id),version:r.version,completedAt:r.completedAt?.toISOString()??null,overdue:!!r.dueAt&&r.dueAt.getTime()<now&&r.status!=="COMPLETED",assigneeName:r.assigneeId?String(user?.displayName||"Former teammate"):null,assigneeInactive:!!r.assigneeId&&(!member||member.status!=="ACTIVE"||!user||user.status!=="ACTIVE"),functionName:r.functionId?String(functions.find(f=>String(f._id)===String(r.functionId))?.name||"Function unavailable"):null};});
}
export async function listTasks(token:string|undefined,weddingId:string,query:TaskQuery={}){
  const c=await context(token,weddingId),q=taskListSchema.parse(query);
  return databaseOperation(async()=>{
    const filter:mongo.Filter<TaskRecord>={weddingId:c.wid};
    if(q.cursor)filter._id={$gt:oid(q.cursor)};
    if(q.status)filter.status=q.status;if(q.priority)filter.priority=q.priority;
    if(q.functionId)filter.functionId=q.functionId==="none"?null:oid(q.functionId);
    if(q.assigneeId)filter.assigneeId=q.assigneeId==="none"?null:q.assigneeId==="me"?c.uid:oid(q.assigneeId);
    const clauses:mongo.Filter<TaskRecord>[]=[];
    if(q.dueFrom||q.dueTo)clauses.push({dueAt:{...(q.dueFrom?{$gte:new Date(q.dueFrom)}:{}),...(q.dueTo?{$lte:new Date(q.dueTo)}:{})}});
    if(q.overdue==="true")clauses.push({dueAt:{$ne:null,$lt:new Date()},status:{$ne:"COMPLETED"}});
    if(q.overdue==="false")clauses.push({$or:[{dueAt:null},{dueAt:{$gte:new Date()}},{status:"COMPLETED"}]});
    if(clauses.length)filter.$and=clauses;
    const rows=await c.db.collection<TaskRecord>("tasks").find(filter).sort({_id:1}).limit(26).toArray();
    return {items:await project(c,rows.slice(0,25)),nextCursor:rows.length>25?String(rows[24]._id):null};
  });
}
export async function readTask(token:string|undefined,weddingId:string,id:string){
  const c=await context(token,weddingId);return databaseOperation(async()=>{const row=await c.db.collection<TaskRecord>("tasks").findOne({_id:oid(id),weddingId:c.wid});if(!row)throw missing();return (await project(c,[row]))[0];});
}
async function notify(c:Context,next:TaskRecord,old:TaskRecord|undefined,session:ClientSession){
  if(!next.assigneeId)return;
  const assigned=String(next.assigneeId)!==String(old?.assigneeId??null);
  const dueChanged=!!old&&next.dueAt?.getTime()!==old.dueAt?.getTime();if(!assigned&&!dueChanged)return;
  const member=await c.db.collection("memberships").findOne({weddingId:c.wid,userId:next.assigneeId,status:"ACTIVE",role:{$in:["ADMIN","ORGANISER"]}},{session});if(!member)return;
  await c.db.collection("notifications").insertOne({weddingId:c.wid,recipientUserId:next.assigneeId,type:assigned?"TASK_ASSIGNED":"TASK_DUE_CHANGED",targetType:"TASK",targetId:next._id,targetVersion:next.version,title:assigned?"Task assigned to you":"Task deadline changed",message:next.title,deduplicationKey:`task/${next._id}/${next.version}`,readAt:null,createdAt:new Date()},{session});
}
export async function createTask(token:string|undefined,weddingId:string,key:string,input:TaskInput){
  const c=await context(token,weddingId),data=taskCreateSchema.parse(input),requestId=creationKeySchema.parse(key);
  const fingerprint=createHash("sha256").update(JSON.stringify(data)).digest("hex");
  return databaseOperation(async()=>{let result:TaskRecord|undefined,replayed=false;
    for(let attempt=0;;attempt++){try{await mongoose.connection.transaction(async session=>{await guard(c,session);
      const receipt=await c.db.collection("taskCreations").findOne({weddingId:c.wid,createdBy:c.uid,requestId},{session});
      if(receipt){if(receipt.fingerprint!==fingerprint)throw new ApiError(409,"IDEMPOTENCY_KEY_REUSED","This creation request was used with different task details.");const row=await c.db.collection<TaskRecord>("tasks").findOne({_id:receipt.taskId,weddingId:c.wid},{session});if(!row)throw missing();result=row;replayed=true;return;}
      await relationships(c,data,undefined,session);const now=new Date();const row:TaskRecord={...stored(data),_id:new Types.ObjectId(),weddingId:c.wid,completedAt:data.status==="COMPLETED"?now:null,version:0,createdAt:now,updatedAt:now};
      await c.db.collection("tasks").insertOne({...row,createdBy:c.uid,updatedBy:c.uid,schemaVersion:1},{session});
      await c.db.collection("taskCreations").insertOne({weddingId:c.wid,createdBy:c.uid,requestId,fingerprint,taskId:row._id,createdAt:now},{session});
      await notify(c,row,undefined,session);result=row;replayed=false;
    });break;}catch(e){if(attempt<2&&(e as {code?:number}).code===11000)continue;throw e;}}
    return {item:(await project(c,[result!]))[0],replayed};
  });
}
export async function editTask(token:string|undefined,weddingId:string,id:string,input:unknown){
  const c=await context(token,weddingId),patch=taskPatchSchema.parse(input);let next:TaskRecord|undefined;
  return databaseOperation(async()=>{await mongoose.connection.transaction(async session=>{await guard(c,session);const old=await c.db.collection<TaskRecord>("tasks").findOne({_id:oid(id),weddingId:c.wid},{session});if(!old)throw missing();if(old.version!==patch.expectedVersion)throw conflict();
    const {expectedVersion,...changes}=patch;const data=taskCreateSchema.parse({...fields(old),...changes});await relationships(c,data,old,session);
    next={...old,...stored(data),version:expectedVersion+1,completedAt:data.status==="COMPLETED"?old.completedAt??new Date():null,updatedAt:new Date()};
    await c.db.collection("tasks").updateOne({_id:old._id,weddingId:c.wid,version:expectedVersion},{$set:{...stored(data),completedAt:next.completedAt,updatedBy:c.uid,updatedAt:next.updatedAt},$inc:{version:1}},{session});await notify(c,next,old,session);
  });return (await project(c,[next!]))[0];});
}
export async function deleteTask(token:string|undefined,weddingId:string,id:string,version:number){
  const c=await context(token,weddingId);await databaseOperation(()=>mongoose.connection.transaction(async session=>{await guard(c,session);const old=await c.db.collection<TaskRecord>("tasks").findOne({_id:oid(id),weddingId:c.wid},{session});if(!old)throw missing();if(old.version!==version)throw conflict();await c.db.collection("tasks").deleteOne({_id:old._id,weddingId:c.wid,version},{session});}));
}
export async function taskOptions(token:string|undefined,weddingId:string,kind:"members"|"functions",cursor?:string){
  const c=await context(token,weddingId);return databaseOperation(async()=>{
    if(kind==="members"){
      const rows=await c.db.collection("memberships").find({weddingId:c.wid,status:"ACTIVE",role:{$in:["ADMIN","ORGANISER"]},...(cursor?{_id:{$gt:oid(cursor)}}:{})},{projection:{userId:1}}).sort({_id:1}).limit(51).toArray();
      const page=rows.slice(0,50),users=await c.db.collection("users").find({_id:{$in:page.map(m=>m.userId)},status:"ACTIVE"},{projection:{displayName:1}}).toArray();
      return {items:page.flatMap(m=>{const u=users.find(u=>String(u._id)===String(m.userId));return u?[{id:String(u._id),label:String(u.displayName)}]:[];}),nextCursor:rows.length>50?String(page[49]._id):null};
    }
    const rows=await c.db.collection("functions").find({weddingId:c.wid,status:{$in:["SCHEDULED","CANCELLED"]},...(cursor?{_id:{$gt:oid(cursor)}}:{})},{projection:{name:1,status:1}}).sort({_id:1}).limit(51).toArray();
    return {items:rows.slice(0,50).map(f=>({id:String(f._id),label:`${f.name}${f.status==="CANCELLED"?" (Cancelled)":""}`})),nextCursor:rows.length>50?String(rows[49]._id):null};
  });
}
export async function taskSummary(token:string|undefined,weddingId:string){
  const c=await context(token,weddingId);return databaseOperation(async()=>{const scope={weddingId:c.wid};const total=await c.db.collection("tasks").countDocuments(scope),completed=await c.db.collection("tasks").countDocuments({...scope,status:"COMPLETED"}),overdue=await c.db.collection("tasks").countDocuments({...scope,status:{$ne:"COMPLETED"},dueAt:{$ne:null,$lt:new Date()}});const mine=await c.db.collection<TaskRecord>("tasks").find({...scope,assigneeId:c.uid,status:{$ne:"COMPLETED"}}).sort({dueAt:1,_id:1}).limit(5).toArray();return {total,completed,overdue,items:await project(c,mine)};});
}

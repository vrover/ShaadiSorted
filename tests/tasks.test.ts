import assert from "node:assert/strict";
import {test} from "node:test";
import {randomBytes,randomUUID} from "node:crypto";
import mongoose,{Types} from "mongoose";
import {accessIndexPlan} from "../src/lib/db/access-indexes.ts";
import {connectDatabase} from "../src/lib/db/connect.ts";
import {register,login} from "../src/modules/auth/service.ts";
import {createWedding} from "../src/modules/weddings/create-service.ts";
import {teamService} from "../src/modules/weddings/team-service.ts";
import {createTask,readTask,listTasks,editTask,deleteTask,taskSummary} from "../src/modules/tasks/service.ts";
import {taskCreateSchema,taskPatchSchema} from "../src/modules/tasks/schemas.ts";
import {notifications} from "../src/modules/functions/service.ts";
import {createApiHandler} from "../src/lib/http/api-handler.ts";

test("task defaults and patches preserve omitted fields and reject authority fields",()=>{
 const data=taskCreateSchema.parse({title:" A task "});assert.equal(data.title,"A task");assert.equal(data.assigneeId,null);assert.equal(data.functionId,null);assert.equal(data.status,"TODO");assert.deepEqual(taskPatchSchema.parse({expectedVersion:0,status:"COMPLETED"}),{expectedVersion:0,status:"COMPLETED"});assert.equal(taskCreateSchema.safeParse({title:"Task",weddingId:new Types.ObjectId().toString()}).success,false);
});

test("Tasks: isolated workflow, tenant scope, replay, conflicts and removed assignees",{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async suite=>{
 const testDb=process.env.TEST_MONGODB_DB||"shaadisorted_test";assert.match(testDb,/^shaadisorted_test(?:_[a-z0-9]+)?$/i);assert.notEqual(testDb,process.env.MONGODB_DB);assert.notEqual(process.env.NODE_ENV,"production");
 process.env.MONGODB_URI=process.env.TEST_MONGODB_URI;process.env.MONGODB_DB=testDb;process.env.APP_ORIGIN="http://localhost:3000";process.env.EMAIL_ENABLED="false";process.env.RATE_LIMIT_IP_SECRET=randomBytes(32).toString("hex");process.env.TOKEN_ENCRYPTION_KEY=randomBytes(32).toString("hex");delete process.env.VERCEL;delete process.env.VERCEL_ENV;
 const c=await connectDatabase(),db=c.connection.db!,run=randomUUID(),users:Types.ObjectId[]=[],weddings:Types.ObjectId[]=[];
 try{
  for(const plan of accessIndexPlan){if(!(await db.listCollections({name:plan.collection},{nameOnly:true}).hasNext()))await db.createCollection(plan.collection);for(const {key,...options}of plan.indexes)await db.collection(plan.collection).createIndex(key,options);}
  async function account(letter:string){const email=`tasks-${run}-${letter}@example.test`;await register({displayName:`Task ${letter}`,email,password:"Synthetic task workflow password"});const a=await login({email,password:"Synthetic task workflow password"});users.push(new Types.ObjectId(a.user.id));return a;}
  const admin=await account("admin"),organiser=await account("organiser"),outsider=await account("outsider");
  const wedding=(await createWedding(admin.token,randomUUID(),{})).wedding,other=(await createWedding(outsider.token,randomUUID(),{})).wedding;weddings.push(new Types.ObjectId(wedding.id),new Types.ObjectId(other.id));
  const member={weddingId:weddings[0],userId:new Types.ObjectId(organiser.user.id),role:"ORGANISER",status:"ACTIVE",version:0,joinedAt:new Date(),schemaVersion:1};await db.collection("memberships").insertOne(member);
  const f=new Types.ObjectId(),cross=new Types.ObjectId();await db.collection("functions").insertOne({_id:f,weddingId:weddings[0],name:"Mehendi",status:"SCHEDULED"});await db.collection("functions").insertOne({_id:cross,weddingId:weddings[1],name:"Other wedding",status:"SCHEDULED"});
  const key=randomUUID(),input=taskCreateSchema.parse({title:"Confirm photographer",description:"Keep this description",functionId:String(f),assigneeId:organiser.user.id,dueAt:"2020-01-01T12:00:00Z",priority:"HIGH",status:"IN_PROGRESS"});let taskId="";
  await suite.test("concurrent creation and lost-response replay yield one task and notification",async()=>{
   const results=await Promise.all([createTask(admin.token,wedding.id,key,input),createTask(admin.token,wedding.id,key,input)]);assert.equal(results[0].item.id,results[1].item.id);taskId=results[0].item.id;assert.equal(results.filter(r=>!r.replayed).length,1);assert.equal((await notifications(organiser.token,wedding.id)).unreadCount,1);await assert.rejects(()=>createTask(admin.token,wedding.id,key,{...input,title:"Changed"}),{status:409});
  });
  await suite.test("service/API reject cross-tenant access and forged relationships",async()=>{
   await assert.rejects(()=>readTask(outsider.token,wedding.id,taskId),{status:404});await assert.rejects(()=>readTask(admin.token,wedding.id,new Types.ObjectId().toString()),{status:404});await assert.rejects(()=>createTask(admin.token,wedding.id,randomUUID(),{...input,functionId:String(cross)}),{code:"INVALID_FUNCTION"});await assert.rejects(()=>createTask(admin.token,wedding.id,randomUUID(),{...input,assigneeId:outsider.user.id}),{code:"INVALID_ASSIGNEE"});
   const handler=createApiHandler(async()=>({allowed:true,headers:{"X-RateLimit-Limit":"300","X-RateLimit-Remaining":"299","X-RateLimit-Reset":"0"},retryAfter:0}));const r=await handler(new Request(`http://localhost:3000/api/weddings/${wedding.id}/tasks`,{method:"POST",headers:{Origin:"http://localhost:3000","Content-Type":"application/json",Cookie:`ss_session=${admin.token}`},body:JSON.stringify({...input,role:"ADMIN"})}));assert.equal(r.status,422);
  });
  await suite.test("concurrent saves have one winner and retain unrelated fields",async()=>{
   const results=await Promise.allSettled([editTask(admin.token,wedding.id,taskId,{expectedVersion:0,status:"COMPLETED"}),editTask(organiser.token,wedding.id,taskId,{expectedVersion:0,status:"COMPLETED"})]);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.filter(r=>r.status==="rejected"&&r.reason.status===409).length,1);const task=await readTask(admin.token,wedding.id,taskId);assert.equal(task.description,input.description);assert.equal(task.assigneeId,input.assigneeId);assert.equal(task.priority,"HIGH");assert.equal(task.overdue,false);assert.ok(task.completedAt);assert.equal((await taskSummary(admin.token,wedding.id)).completed,1);
   const reopened=await editTask(admin.token,wedding.id,taskId,{expectedVersion:task.version,status:"TODO"});assert.equal(reopened.completedAt,null);assert.equal(reopened.overdue,true);
  });
  await suite.test("deadline notification is durable, recipient-scoped and task-targeted",async()=>{
   const old=await readTask(admin.token,wedding.id,taskId);await editTask(admin.token,wedding.id,taskId,{expectedVersion:old.version,dueAt:"2020-01-02T12:00:00Z"});const ns=await notifications(organiser.token,wedding.id);assert.equal(ns.items.length,2);assert.ok(ns.items.every(n=>n.targetType==="TASK"&&n.targetId===taskId));await notifications(admin.token,wedding.id,ns.items[0].id);assert.equal((await notifications(organiser.token,wedding.id)).unreadCount,2);
  });
  await suite.test("removal succeeds and retains the visible inactive assignee until explicit reassignment",async()=>{
   await teamService.removeOrganiser(admin.token,wedding.id,organiser.user.id,0);const task=await readTask(admin.token,wedding.id,taskId);assert.equal(task.assigneeId,organiser.user.id);assert.equal(task.assigneeInactive,true);assert.equal(task.assigneeName,organiser.user.displayName);await assert.rejects(()=>listTasks(organiser.token,wedding.id),{status:404});
   const edited=await editTask(admin.token,wedding.id,taskId,{expectedVersion:task.version,title:"Still assigned to former teammate"});assert.equal(edited.assigneeId,organiser.user.id);assert.equal(edited.assigneeInactive,true);
   await assert.rejects(()=>createTask(admin.token,wedding.id,randomUUID(),input),{code:"INVALID_ASSIGNEE"});const reassigned=await editTask(admin.token,wedding.id,taskId,{expectedVersion:edited.version,assigneeId:admin.user.id});assert.equal(reassigned.assigneeInactive,false);assert.equal((await listTasks(admin.token,wedding.id,{assigneeId:"me",overdue:"true"})).items.length,1);assert.equal((await listTasks(admin.token,wedding.id,{assigneeId:"none"})).items.length,0);
  });
  await suite.test("deletion retains the creation receipt and cannot recreate the old task",async()=>{
   const task=await readTask(admin.token,wedding.id,taskId);await deleteTask(admin.token,wedding.id,taskId,task.version);await assert.rejects(()=>createTask(admin.token,wedding.id,key,input),{status:404});assert.equal(await db.collection("taskCreations").countDocuments({weddingId:weddings[0]}),1);assert.equal((await taskSummary(admin.token,wedding.id)).total,0);
  });
 }finally{
  for(const name of ["tasks","taskCreations","functions","notifications","albums","guestLinks","memberships","weddingCreations"])await db.collection(name).deleteMany({weddingId:{$in:weddings}});
  await db.collection("weddings").deleteMany({_id:{$in:weddings}});await db.collection("sessions").deleteMany({userId:{$in:users}});await db.collection("users").deleteMany({_id:{$in:users}});await mongoose.disconnect();
 }
});

import assert from "node:assert/strict";
import {test} from "node:test";
import {randomBytes,randomUUID} from "node:crypto";
import mongoose,{Types} from "mongoose";
import {accessIndexPlan} from "../src/lib/db/access-indexes.ts";
import {connectDatabase} from "../src/lib/db/connect.ts";
import {register,login} from "../src/modules/auth/service.ts";
import {createWedding} from "../src/modules/weddings/create-service.ts";
import {createFunction,deleteFunction,continueDeletion} from "../src/modules/functions/service.ts";
import {functionInputSchema} from "../src/modules/functions/schemas.ts";
import {vendorCreateSchema,vendorPatchSchema} from "../src/modules/vendors/schemas.ts";
import {createVendor,readVendor,listVendors,editVendor,deleteVendor,vendorFunctionOptions} from "../src/modules/vendors/service.ts";
import {createApiHandler} from "../src/lib/http/api-handler.ts";

test("vendor schemas: optional contacts, canonical associations and strict patches",()=>{
 const a=new Types.ObjectId().toString(),b=new Types.ObjectId().toString();const v=vendorCreateSchema.parse({displayName:" Photos ",category:"PHOTOGRAPHY",email:"",functionIds:[b,a]});assert.equal(v.displayName,"Photos");assert.equal(v.phone,null);assert.equal(v.email,null);assert.equal(v.status,"SHORTLISTED");assert.deepEqual(v.functionIds,[a,b].sort());assert.deepEqual(vendorPatchSchema.parse({expectedVersion:0,status:"BOOKED"}),{expectedVersion:0,status:"BOOKED"});
 for(const extra of [{functionIds:[a,a]},{websiteUrl:"https://user:secret@example.test"},{mapUrl:"javascript:alert(1)"},{phone:"abc"},{role:"ADMIN"},{googlePlaceId:"unreviewed-source"},{category:"Inquiry"}])assert.equal(vendorCreateSchema.safeParse({displayName:"Photos",category:"PHOTOGRAPHY",...extra}).success,false);
});

test("Vendors: isolated scope, replay, concurrency, associations and deletion",{skip:!process.env.TEST_MONGODB_URI,timeout:150000},async suite=>{
 const testDb=process.env.TEST_MONGODB_DB||"shaadisorted_test";assert.match(testDb,/^shaadisorted_test(?:_[a-z0-9]+)?$/i);assert.notEqual(testDb,process.env.MONGODB_DB);assert.notEqual(process.env.NODE_ENV,"production");
 process.env.MONGODB_URI=process.env.TEST_MONGODB_URI;process.env.MONGODB_DB=testDb;process.env.APP_ORIGIN="http://localhost:3000";process.env.EMAIL_ENABLED="false";process.env.RATE_LIMIT_IP_SECRET=randomBytes(32).toString("hex");process.env.TOKEN_ENCRYPTION_KEY=randomBytes(32).toString("hex");delete process.env.VERCEL;delete process.env.VERCEL_ENV;
 const c=await connectDatabase(),db=c.connection.db!,run=randomUUID(),users:Types.ObjectId[]=[],weddings:Types.ObjectId[]=[];
 try{
  for(const plan of accessIndexPlan){if(!(await db.listCollections({name:plan.collection},{nameOnly:true}).hasNext()))await db.createCollection(plan.collection);for(const {key,...options}of plan.indexes)await db.collection(plan.collection).createIndex(key,options);}
  async function account(letter:string){const email=`vendors-${run}-${letter}@example.test`;await register({displayName:`Vendor ${letter}`,email,password:"Synthetic vendor workflow password"});const a=await login({email,password:"Synthetic vendor workflow password"});users.push(new Types.ObjectId(a.user.id));return a;}
  const a=await account("admin"),b=await account("organiser"),other=await account("outsider");
  const w=(await createWedding(a.token,randomUUID(),{})).wedding,w2=(await createWedding(other.token,randomUUID(),{})).wedding;weddings.push(new Types.ObjectId(w.id),new Types.ObjectId(w2.id));await db.collection("memberships").insertOne({weddingId:weddings[0],userId:new Types.ObjectId(b.user.id),role:"ORGANISER",status:"ACTIVE",version:0,joinedAt:new Date(),schemaVersion:1});
  const f=(await createFunction(a.token,w.id,randomUUID(),functionInputSchema.parse({name:"Mehendi",startsAt:"2027-02-16T12:00:00Z"}))).item,f2=(await createFunction(a.token,w.id,randomUUID(),functionInputSchema.parse({name:"Wedding",startsAt:"2027-02-18T12:00:00Z"}))).item,cross=(await createFunction(other.token,w2.id,randomUUID(),functionInputSchema.parse({name:"Other",startsAt:"2027-02-18T12:00:00Z"}))).item;
  const input=vendorCreateSchema.parse({displayName:"Photo [Studio]",category:"PHOTOGRAPHY",functionIds:[f.id,f2.id],internalNotes:"Private planning note"}),key=randomUUID();let vid="";
  await suite.test("duplicate concurrent creates and canonical reordered retries yield one vendor",async()=>{
   const results=await Promise.all([createVendor(a.token,w.id,key,input),createVendor(a.token,w.id,key,{...input,functionIds:[...input.functionIds].reverse()})]);vid=results[0].item.id;assert.equal(vid,results[1].item.id);assert.equal(results.filter(r=>!r.replayed).length,1);assert.equal(results[0].item.functions.length,2);await assert.rejects(()=>createVendor(a.token,w.id,key,{...input,displayName:"Changed"}),{status:409});
  });
  await suite.test("cross-wedding services, relationships and forged API authority are rejected",async()=>{
   await assert.rejects(()=>readVendor(other.token,w.id,vid),{status:404});await assert.rejects(()=>readVendor(a.token,w2.id,vid),{status:404});await assert.rejects(()=>createVendor(a.token,w.id,randomUUID(),{...input,functionIds:[cross.id]}),{code:"INVALID_FUNCTION"});await assert.rejects(()=>editVendor(a.token,w.id,vid,{expectedVersion:0,functionIds:[cross.id]}),{code:"INVALID_FUNCTION"});assert.equal((await readVendor(a.token,w.id,vid)).version,0);
   const handler=createApiHandler(async()=>({allowed:true,headers:{"X-RateLimit-Limit":"300","X-RateLimit-Remaining":"299","X-RateLimit-Reset":"0"},retryAfter:0}));const headers={Origin:"http://localhost:3000","Content-Type":"application/json",Cookie:`ss_session=${a.token}`,"Idempotency-Key":randomUUID()};const r=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/vendors`,{method:"POST",headers,body:JSON.stringify({...input,role:"ADMIN"})}));assert.equal(r.status,422);
   const privateRead=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/vendors/${vid}`,{headers:{Cookie:`ss_session=${a.token}`}}));assert.equal(privateRead.status,200);assert.match(privateRead.headers.get("Cache-Control")||"",/no-store/);const leak=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/vendors/${vid}`,{headers:{Cookie:`ss_session=${other.token}`}}));assert.equal(leak.status,404);
  });
  await suite.test("concurrent versioned saves have one winner and preserve omitted fields",async()=>{
   const results=await Promise.allSettled([editVendor(a.token,w.id,vid,{expectedVersion:0,status:"BOOKED"}),editVendor(b.token,w.id,vid,{expectedVersion:0,status:"CONTACTED"})]);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.filter(r=>r.status==="rejected"&&r.reason.status===409).length,1);const v=await readVendor(a.token,w.id,vid);assert.equal(v.internalNotes,input.internalNotes);assert.deepEqual(v.functionIds,input.functionIds);assert.equal(v.contactPerson,null);await assert.rejects(()=>deleteVendor(a.token,w.id,vid,0),{status:409});
  });
  await suite.test("literal search, combined filters, wedding-wide records and options are scoped",async()=>{
   await createVendor(a.token,w.id,randomUUID(),{displayName:"Photo [Studio]",category:"PHOTOGRAPHY"});await createVendor(other.token,w2.id,randomUUID(),{displayName:input.displayName,category:"PHOTOGRAPHY"});
   const v=await readVendor(a.token,w.id,vid);assert.equal((await listVendors(a.token,w.id,{q:"[Studio]",category:"PHOTOGRAPHY",status:v.status,functionId:f.id})).items.length,1);assert.equal((await listVendors(a.token,w.id,{functionId:"none"})).items.length,1);assert.equal((await listVendors(a.token,w.id,{q:".*"})).items.length,0);assert.equal((await vendorFunctionOptions(a.token,w.id)).items.length,2);
  });
  await suite.test("function deletion removes only that association, increments version and prevents stale re-linking",async()=>{
   const before=await readVendor(a.token,w.id,vid);let removal=await deleteFunction(a.token,w.id,f.id,0);for(let i=0;!removal.completed&&i<8;i++)removal=await continueDeletion(a.token,w.id,f.id);assert.equal(removal.completed,true);
   const after=await readVendor(a.token,w.id,vid);assert.deepEqual(after.functionIds,[f2.id]);assert.ok(after.version>before.version);await assert.rejects(()=>editVendor(a.token,w.id,vid,{expectedVersion:before.version,functionIds:input.functionIds}),{status:409});await assert.rejects(()=>editVendor(a.token,w.id,vid,{expectedVersion:after.version,functionIds:input.functionIds}),{code:"INVALID_FUNCTION"});
  });
  await suite.test("revoked organisers lose access; deletion preserves functions/tasks and retains minimal receipts",async()=>{
   await db.collection("memberships").updateOne({weddingId:weddings[0],userId:new Types.ObjectId(b.user.id)},{$set:{status:"REVOKED"}});await assert.rejects(()=>listVendors(b.token,w.id),{status:404});await assert.rejects(()=>createVendor(b.token,w.id,randomUUID(),input),{status:404});
   const taskId=new Types.ObjectId();await db.collection("tasks").insertOne({_id:taskId,weddingId:weddings[0],functionId:new Types.ObjectId(f2.id)});const v=await readVendor(a.token,w.id,vid);await deleteVendor(a.token,w.id,vid,v.version);await assert.rejects(()=>createVendor(a.token,w.id,key,input),{status:404});assert.ok(await db.collection("functions").findOne({_id:new Types.ObjectId(f2.id),weddingId:weddings[0]}));assert.ok(await db.collection("tasks").findOne({_id:taskId,weddingId:weddings[0]}));const receipt=await db.collection("vendorCreations").findOne({weddingId:weddings[0],requestId:key});assert.deepEqual(Object.keys(receipt!).sort(),["_id","weddingId","createdBy","requestId","fingerprint","vendorId","createdAt"].sort());
  });
 }finally{
  for(const name of ["vendors","vendorCreations","functions","functionCreations","tasks","notifications","albums","guestLinks","memberships","weddingCreations"])await db.collection(name).deleteMany({weddingId:{$in:weddings}});
  await db.collection("weddings").deleteMany({_id:{$in:weddings}});await db.collection("sessions").deleteMany({userId:{$in:users}});await db.collection("users").deleteMany({_id:{$in:users}});await mongoose.disconnect();
 }
});

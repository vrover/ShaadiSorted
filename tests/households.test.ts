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
import {householdCreateSchema,householdPatchSchema,eligibilitySchema} from "../src/modules/households/schemas.ts";
import {createHousehold,readHousehold,listHouseholds,editHousehold,setHouseholdInvitation,householdOptions,deleteHousehold,continueHouseholdDeletion} from "../src/modules/households/service.ts";
import {createApiHandler} from "../src/lib/http/api-handler.ts";

test("household schemas: optional contacts, canonical invitations and strict patches",()=>{
 const a=new Types.ObjectId().toString(),b=new Types.ObjectId().toString();
 const value=householdCreateSchema.parse({displayName:" Family ",primaryContactName:" Contact ",email:"",invitedFunctionIds:[b,a]});
 assert.equal(value.displayName,"Family");assert.equal(value.email,null);assert.equal(value.phone,null);assert.deepEqual(value.invitedFunctionIds,[a,b].sort());
 assert.deepEqual(householdPatchSchema.parse({expectedVersion:0,group:"Friends"}),{expectedVersion:0,group:"Friends"});
 for(const extra of [{invitedFunctionIds:[a,a]},{email:"invalid"},{phone:"abc"},{role:"ADMIN"},{response:"ATTENDING"}])assert.equal(householdCreateSchema.safeParse({displayName:"Family",primaryContactName:"Contact",...extra}).success,false);
 assert.equal(householdPatchSchema.safeParse({expectedVersion:0,invitedFunctionIds:[]}).success,false);
 assert.equal(eligibilitySchema.safeParse({invited:false,expectedVersion:null}).success,false);
});

test("Households: isolated scope, replay, versioned eligibility and lifecycle",{skip:!process.env.TEST_MONGODB_URI,timeout:150000},async suite=>{
 const testDb=process.env.TEST_MONGODB_DB||"shaadisorted_test";assert.match(testDb,/^shaadisorted_test(?:_[a-z0-9]+)?$/i);assert.notEqual(testDb,process.env.MONGODB_DB);assert.notEqual(process.env.NODE_ENV,"production");
 process.env.MONGODB_URI=process.env.TEST_MONGODB_URI;process.env.MONGODB_DB=testDb;process.env.APP_ORIGIN="http://localhost:3000";process.env.EMAIL_ENABLED="false";process.env.RATE_LIMIT_IP_SECRET=randomBytes(32).toString("hex");process.env.TOKEN_ENCRYPTION_KEY=randomBytes(32).toString("hex");delete process.env.VERCEL;delete process.env.VERCEL_ENV;
 const c=await connectDatabase(),db=c.connection.db!,run=randomUUID(),users:Types.ObjectId[]=[],weddings:Types.ObjectId[]=[];
 try{
  for(const plan of accessIndexPlan){if(!(await db.listCollections({name:plan.collection},{nameOnly:true}).hasNext()))await db.createCollection(plan.collection);for(const {key,...options}of plan.indexes)await db.collection(plan.collection).createIndex(key,options);}
  async function account(letter:string){const email=`households-${run}-${letter}@example.test`;await register({displayName:`Household ${letter}`,email,password:"Synthetic household workflow password"});const a=await login({email,password:"Synthetic household workflow password"});users.push(new Types.ObjectId(a.user.id));return a;}
  const a=await account("admin"),b=await account("organiser"),other=await account("outsider");
  const w=(await createWedding(a.token,randomUUID(),{})).wedding,w2=(await createWedding(other.token,randomUUID(),{})).wedding;weddings.push(new Types.ObjectId(w.id),new Types.ObjectId(w2.id));
  await db.collection("memberships").insertOne({weddingId:weddings[0],userId:new Types.ObjectId(b.user.id),role:"ORGANISER",status:"ACTIVE",version:0,joinedAt:new Date(),schemaVersion:1});
  const f=(await createFunction(a.token,w.id,randomUUID(),functionInputSchema.parse({name:"Engagement",startsAt:"2027-02-16T12:00:00Z"}))).item,f2=(await createFunction(a.token,w.id,randomUUID(),functionInputSchema.parse({name:"Wedding",startsAt:"2027-02-18T12:00:00Z"}))).item,cross=(await createFunction(other.token,w2.id,randomUUID(),functionInputSchema.parse({name:"Other",startsAt:"2027-02-18T12:00:00Z"}))).item;
  const input=householdCreateSchema.parse({displayName:"Family [A]",primaryContactName:"Contact",email:"family@example.test",group:"Friends",invitedFunctionIds:[f.id,f2.id]}),key=randomUUID();let hid="";
  await suite.test("concurrent canonical retries atomically create one household and hidden link",async()=>{
   const results=await Promise.all([createHousehold(a.token,w.id,key,input),createHousehold(a.token,w.id,key,{...input,invitedFunctionIds:[...input.invitedFunctionIds].reverse()})]);hid=results[0].item.id;
   assert.equal(hid,results[1].item.id);assert.equal(results.filter(r=>!r.replayed).length,1);assert.equal(results[0].item.functions.length,2);
   assert.equal(await db.collection("guestLinks").countDocuments({weddingId:weddings[0],householdId:new Types.ObjectId(hid)}),1);
   assert.ok(!JSON.stringify(results).includes("token"));assert.equal(await db.collection("emailDeliveries").countDocuments({weddingId:weddings[0]}),0);
   await assert.rejects(()=>createHousehold(a.token,w.id,key,{...input,displayName:"Changed"}),{status:409});
  });
  await suite.test("tenant access, related IDs and forged API fields are rejected",async()=>{
   await assert.rejects(()=>readHousehold(other.token,w.id,hid),{status:404});await assert.rejects(()=>readHousehold(a.token,w2.id,hid),{status:404});
   await assert.rejects(()=>createHousehold(a.token,w.id,randomUUID(),{...input,invitedFunctionIds:[cross.id]}),{code:"INVALID_FUNCTION"});
   await assert.rejects(()=>setHouseholdInvitation(a.token,w.id,hid,cross.id,{invited:true,expectedVersion:null}),{code:"INVALID_FUNCTION"});
   const handler=createApiHandler(async()=>({allowed:true,headers:{"X-RateLimit-Limit":"300","X-RateLimit-Remaining":"299","X-RateLimit-Reset":"0"},retryAfter:0})),headers={Origin:"http://localhost:3000","Content-Type":"application/json",Cookie:`ss_session=${a.token}`,"Idempotency-Key":randomUUID()};
   const r=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/households`,{method:"POST",headers,body:JSON.stringify({...input,response:"ATTENDING"})}));assert.equal(r.status,422);
   const read=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/households/${hid}`,{headers}));assert.equal(read.status,200);assert.match(read.headers.get("Cache-Control")||"",/no-store/);
   const denied=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/households/${hid}`,{headers:{Cookie:`ss_session=${other.token}`}}));assert.equal(denied.status,404);
  });
  await suite.test("versioned contact edits have one winner and preserve RSVP data",async()=>{
   await db.collection("householdFunctions").updateOne({weddingId:weddings[0],householdId:new Types.ObjectId(hid),functionId:new Types.ObjectId(f.id)},{$set:{response:"ATTENDING",accompanyingCount:3,respondedAt:new Date(),respondedBy:"HOUSEHOLD"}});
   const results=await Promise.allSettled([editHousehold(a.token,w.id,hid,{expectedVersion:0,primaryContactName:"Winner A"}),editHousehold(b.token,w.id,hid,{expectedVersion:0,primaryContactName:"Winner B"})]);
   assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.filter(r=>r.status==="rejected"&&r.reason.status===409).length,1);
   const row=await db.collection("households").findOne({_id:new Types.ObjectId(hid)});assert.equal(row?.contactVersion,1);
   assert.equal((await db.collection("householdFunctions").findOne({householdId:new Types.ObjectId(hid),functionId:new Types.ObjectId(f.id)}))?.accompanyingCount,3);
  });
  await suite.test("invitation conflicts are per-function, uninvite preserves and reinvite resets response",async()=>{
   const results=await Promise.allSettled([setHouseholdInvitation(a.token,w.id,hid,f.id,{invited:false,expectedVersion:0}),setHouseholdInvitation(b.token,w.id,hid,f.id,{invited:false,expectedVersion:0})]);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.filter(r=>r.status==="rejected"&&r.reason.status===409).length,1);
   const pair=await db.collection("householdFunctions").findOne({householdId:new Types.ObjectId(hid),functionId:new Types.ObjectId(f.id)});assert.equal(pair?.response,"ATTENDING");assert.equal(pair?.accompanyingCount,3);
   const before=await readHousehold(a.token,w.id,hid);const result=await setHouseholdInvitation(a.token,w.id,hid,f.id,{invited:true,expectedVersion:1});assert.ok(result.item.householdVersion>before.version);
   const reset=await db.collection("householdFunctions").findOne({_id:pair!._id});assert.equal(reset?.response,"AWAITING");assert.equal(reset?.accompanyingCount,0);assert.equal(reset?.respondedAt,null);
   const options=await householdOptions(a.token,w.id,"functions",undefined,hid);assert.equal(options.items.find(o=>o.id===f.id)?.version,2);
  });
  await suite.test("duplicate contacts allowed; literal and combined filters and options stay scoped",async()=>{
   await createHousehold(a.token,w.id,randomUUID(),{...input,group:null,invitedFunctionIds:[]});await createHousehold(other.token,w2.id,randomUUID(),{...input,group:"Other",invitedFunctionIds:[]});
   assert.equal((await listHouseholds(a.token,w.id,{q:"[A]",group:"Friends",functionId:f.id})).items.length,1);assert.equal((await listHouseholds(a.token,w.id,{functionId:"none",ungrouped:"true"})).items.length,1);assert.equal((await listHouseholds(a.token,w.id,{q:".*"})).items.length,0);
   assert.deepEqual((await householdOptions(a.token,w.id,"groups")).items.map(g=>g.id),["Friends"]);
  });
  await suite.test("function deletion removes only its invitation and invalidates stale household edits",async()=>{
   const before=await readHousehold(a.token,w.id,hid);let removal=await deleteFunction(a.token,w.id,f.id,0);for(let i=0;!removal.completed&&i<8;i++)removal=await continueDeletion(a.token,w.id,f.id);assert.equal(removal.completed,true);
   const after=await readHousehold(a.token,w.id,hid);assert.deepEqual(after.functions.map(f=>f.id),[f2.id]);assert.ok(after.version>before.version);await assert.rejects(()=>editHousehold(a.token,w.id,hid,{expectedVersion:before.version,group:"Stale"}),{status:409});
  });
  await suite.test("revocation and bounded deletion revoke links, preserve planning data and retain minimal receipts",async()=>{
   await db.collection("memberships").updateOne({weddingId:weddings[0],userId:new Types.ObjectId(b.user.id)},{$set:{status:"REVOKED"}});await assert.rejects(()=>listHouseholds(b.token,w.id),{status:404});await assert.rejects(()=>editHousehold(b.token,w.id,hid,{expectedVersion:0,group:null}),{status:404});
   const h=await readHousehold(a.token,w.id,hid);let result=await deleteHousehold(a.token,w.id,hid,h.version);
   const link=await db.collection("guestLinks").findOne({weddingId:weddings[0],householdId:new Types.ObjectId(hid)});assert.equal(link?.status,"REVOKED");assert.equal(link?.tokenEncrypted,undefined);assert.ok(link?.tokenHash);
   await assert.rejects(()=>readHousehold(a.token,w.id,hid),{status:404});for(let i=0;!result.completed&&i<4;i++)result=await continueHouseholdDeletion(a.token,w.id,hid);assert.equal(result.completed,true);
   assert.equal(await db.collection("householdFunctions").countDocuments({householdId:new Types.ObjectId(hid)}),0);assert.ok(await db.collection("functions").findOne({_id:new Types.ObjectId(f2.id)}));assert.equal((await listHouseholds(a.token,w.id)).items.length,1);
   await assert.rejects(()=>createHousehold(a.token,w.id,key,input),{status:404});const receipt=await db.collection("householdCreations").findOne({weddingId:weddings[0],requestId:key});assert.deepEqual(Object.keys(receipt!).sort(),["_id","weddingId","createdBy","requestId","fingerprint","householdId","createdAt"].sort());
  });
 }finally{
  for(const name of ["households","householdFunctions","householdCreations","emailDeliveries","functions","functionCreations","notifications","albums","guestLinks","memberships","weddingCreations"])await db.collection(name).deleteMany({weddingId:{$in:weddings}});
  await db.collection("weddings").deleteMany({_id:{$in:weddings}});await db.collection("sessions").deleteMany({userId:{$in:users}});await db.collection("users").deleteMany({_id:{$in:users}});await mongoose.disconnect();
 }
});

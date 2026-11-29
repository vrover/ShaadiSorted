import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import mongoose,{Types} from 'mongoose';
import {accessIndexPlan} from '../src/lib/db/access-indexes.ts';
import {connectDatabase} from '../src/lib/db/connect.ts';
import {register,login} from '../src/modules/auth/service.ts';
import {createWedding} from '../src/modules/weddings/create-service.ts';
import {createFunction,editFunction,deleteFunction,continueDeletion,readFunction,listFunctions,notifications} from '../src/modules/functions/service.ts';
import {functionInputSchema,localSchedule,scheduleFromInput} from '../src/modules/functions/schemas.ts';
test('function schedules and strict boundaries',()=>{
 assert.equal(localSchedule('2027-02-16T12:00','Asia/Kolkata'),'2027-02-16T06:30:00.000Z');
 assert.throws(()=>localSchedule('2027-03-14T02:30','America/New_York'));
 assert.notEqual(localSchedule('2027-11-07T01:30','America/New_York'),localSchedule('2027-11-07T01:30','America/New_York','later'));
 const later=localSchedule('2027-11-07T01:30','America/New_York','later');
 assert.equal(scheduleFromInput('2027-11-07T01:30','America/New_York',later),later);
 assert.equal(scheduleFromInput('2027-11-07T01:30','America/New_York'),localSchedule('2027-11-07T01:30','America/New_York'));
 assert.equal(scheduleFromInput('2027-11-07T02:30','America/New_York',later),localSchedule('2027-11-07T02:30','America/New_York'));
 assert.equal(functionInputSchema.safeParse({name:'x',startsAt:'2027-02-16T12:00:00Z',endsAt:'2027-02-15T12:00:00Z'}).success,false);
 assert.equal(functionInputSchema.safeParse({name:'x',startsAt:'2027-02-16T12:00:00Z',streamUrl:'javascript:alert(1)'}).success,false);
});
test('functions isolated workflow, replay, conflicts, notifications and deletion',{skip:!process.env.TEST_MONGODB_URI,timeout:120000},async()=>{
 const database=process.env.TEST_MONGODB_DB||'shaadisorted_test';assert.match(database,/^shaadisorted_test(?:_[a-z0-9]+)?$/i);assert.notEqual(database,process.env.MONGODB_DB);assert.notEqual(process.env.NODE_ENV,'production');
 process.env.MONGODB_URI=process.env.TEST_MONGODB_URI;process.env.MONGODB_DB=database;process.env.RATE_LIMIT_IP_SECRET=randomBytes(32).toString('hex');process.env.TOKEN_ENCRYPTION_KEY=randomBytes(32).toString('hex');process.env.EMAIL_ENABLED='false';delete process.env.VERCEL;delete process.env.VERCEL_ENV;
 const c=await connectDatabase();const db=c.connection.db!;const users:Types.ObjectId[]=[],weddings:Types.ObjectId[]=[];const run=randomUUID();
 try{
 for(const plan of accessIndexPlan){if(!(await db.listCollections({name:plan.collection},{nameOnly:true}).hasNext()))await db.createCollection(plan.collection);for(const {key,...options} of plan.indexes)await db.collection(plan.collection).createIndex(key,options);}
 async function account(letter:string){const email=`functions-${run}-${letter}@example.test`;await register({displayName:'Functions Test',email,password:'Synthetic functions test password'});const a=await login({email,password:'Synthetic functions test password'});users.push(new Types.ObjectId(a.user.id));return a;}
 const a=await account('a'),b=await account('b'),outsider=await account('c');
 const w=(await createWedding(a.token,randomUUID(),{})).wedding;const wid=new Types.ObjectId(w.id);weddings.push(wid);
 await db.collection('memberships').insertOne({weddingId:wid,userId:new Types.ObjectId(b.user.id),role:'ORGANISER',status:'ACTIVE',version:0});
 const input=functionInputSchema.parse({name:'Mehendi',startsAt:'2027-02-16T12:00:00Z'}),key=randomUUID();
 const created=await Promise.all([createFunction(a.token,w.id,key,input),createFunction(a.token,w.id,key,input)]);assert.equal(created[0].item.id,created[1].item.id);const item=created[0].item;
 assert.ok((await db.collection('functions').findOne({_id:new Types.ObjectId(item.id)}))?.startsAt instanceof Date);
 await assert.rejects(()=>readFunction(outsider.token,w.id,item.id),{status:404});
 await assert.rejects(()=>createFunction(a.token,w.id,key,{...input,name:'Other'}),{status:409});
 await assert.rejects(()=>editFunction(a.token,w.id,item.id,{expectedVersion:0,endsAt:"2027-02-15T12:00:00Z"}),{status:422});
 const changes={...input,name:'Updated',startsAt:'2027-02-17T12:00:00Z',expectedVersion:0,status:'SCHEDULED'};
 const saves=await Promise.allSettled([editFunction(a.token,w.id,item.id,changes),editFunction(b.token,w.id,item.id,changes)]);assert.equal(saves.filter(s=>s.status==='fulfilled').length,1);assert.equal(saves.filter(s=>s.status==='rejected'&&s.reason.status===409).length,1);
 const all=await db.collection('notifications').find({weddingId:wid}).toArray();assert.equal(all.length,1);
 const recipient=String(all[0].recipientUserId)===b.user.id?b:a;const other=recipient===b?a:b;
 assert.equal((await notifications(recipient.token,w.id)).unreadCount,1);await notifications(other.token,w.id,String(all[0]._id));assert.equal((await notifications(recipient.token,w.id)).unreadCount,1);await notifications(recipient.token,w.id,String(all[0]._id));assert.equal((await notifications(recipient.token,w.id)).unreadCount,0);
 const current=await readFunction(a.token,w.id,item.id);const {id,version,status,...fields}=current;void status;
 await editFunction(a.token,w.id,id,{...fields,status:'CANCELLED',expectedVersion:version});assert.equal((await listFunctions(a.token,w.id,'SCHEDULED')).items.length,0);
 const fid=new Types.ObjectId(id);await db.collection('tasks').insertOne({weddingId:wid,functionId:fid,version:0});await db.collection('vendors').insertOne({weddingId:wid,functionIds:[fid],version:0});await db.collection('householdFunctions').insertOne({weddingId:wid,functionId:fid});
 let deletion=await deleteFunction(a.token,w.id,id,version+1);for(let i=0;!deletion.completed&&i<8;i++)deletion=await continueDeletion(a.token,w.id,id);assert.equal(deletion.completed,true);assert.equal((await db.collection('tasks').findOne({weddingId:wid}))?.functionId,null);assert.deepEqual((await db.collection('vendors').findOne({weddingId:wid}))?.functionIds,[]);assert.equal(await db.collection('householdFunctions').countDocuments({weddingId:wid}),0);
 await assert.rejects(()=>createFunction(a.token,w.id,key,input),{status:404});
 await db.collection('memberships').updateOne({weddingId:wid,userId:new Types.ObjectId(b.user.id)},{$set:{status:'REVOKED'}});await assert.rejects(()=>notifications(b.token,w.id),{status:404});
 }finally{for(const name of ['functions','functionCreations','notifications','tasks','vendors','householdFunctions','albums','guestLinks','memberships','weddingCreations'])await db.collection(name).deleteMany({weddingId:{$in:weddings}});await db.collection('weddings').deleteMany({_id:{$in:weddings}});await db.collection('sessions').deleteMany({userId:{$in:users}});await db.collection('users').deleteMany({_id:{$in:users}});await mongoose.disconnect();}
});

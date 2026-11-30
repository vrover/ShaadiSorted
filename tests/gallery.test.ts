import assert from "node:assert/strict";
import {test} from "node:test";
import {randomBytes,randomUUID,createHash} from "node:crypto";
import mongoose,{Types} from "mongoose";
import sharp from "sharp";
import {accessIndexPlan} from "../src/lib/db/access-indexes.ts";
import {connectDatabase} from "../src/lib/db/connect.ts";
import {register,login} from "../src/modules/auth/service.ts";
import {createWedding} from "../src/modules/weddings/create-service.ts";
import {createFunction,deleteFunction,continueDeletion} from "../src/modules/functions/service.ts";
import {functionInputSchema} from "../src/modules/functions/schemas.ts";
import {createGalleryService} from "../src/modules/gallery/service.ts";
import {albumCreateSchema,uploadSchema,MAX_IMAGE_BYTES} from "../src/modules/gallery/schemas.ts";
import {processImage} from "../src/lib/media/images.ts";
import {r2Storage,storageUnavailable,type GalleryStorage} from "../src/lib/media/storage.ts";
import {createApiHandler} from "../src/lib/http/api-handler.ts";

test("gallery schemas reject forged authority, keys, video, oversized input and cover uploads",()=>{
 assert.deepEqual(albumCreateSchema.parse({title:" Moments "}),{title:"Moments",functionId:null});
 const good={uploadId:randomUUID(),contentType:"image/jpeg",sizeBytes:100};assert.equal(uploadSchema.parse(good).purpose,"GALLERY");
 for(const extra of [{purpose:"COVER"},{contentType:"image/heic"},{sizeBytes:MAX_IMAGE_BYTES+1},{key:"other-wedding/photo"},{uploadedBy:"other-user"},{status:"READY"}])assert.equal(uploadSchema.safeParse({...good,...extra}).success,false);
});
test("image validation reorients, strips metadata and refuses mismatched or unsupported bytes",async()=>{
 const bytes=await sharp({create:{width:16,height:8,channels:3,background:"#56354a"}}).jpeg().withMetadata({orientation:6}).toBuffer();
 const image=await processImage(bytes,"image/jpeg"),meta=await sharp(image.display).metadata();assert.equal(image.width,8);assert.equal(image.height,16);assert.equal(meta.format,"webp");assert.equal(meta.exif,undefined);assert.equal(meta.orientation,undefined);assert.ok(image.thumbnail.length>0);
 await assert.rejects(()=>processImage(bytes,"image/png"),{code:"INVALID_IMAGE"});await assert.rejects(()=>processImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),"image/png"),{code:"INVALID_IMAGE"});await assert.rejects(()=>processImage(Buffer.from("not an image"),"image/webp"),{code:"INVALID_IMAGE"});
});
function deferred(){let release!:()=>void;const promise=new Promise<void>(resolve=>{release=resolve;});return {promise,release};}
class FakeStorage implements GalleryStorage{
 objects=new Map<string,Buffer>();enabled=true;failThumb=false;failRemove=false;blockRead:{started:ReturnType<typeof deferred>;resume:ReturnType<typeof deferred>}|null=null;blockPut:{started:ReturnType<typeof deferred>;resume:ReturnType<typeof deferred>}|null=null;
 ready(){return this.enabled;}identity(){return "isolated-fake-gallery";}
 async uploadUrl(key:string,_type:string,_bytes:number,expiresIn:number){assert.ok(expiresIn>0&&expiresIn<=300);return `https://fake.r2.cloudflarestorage.com/${key}`;}
 async viewUrl(key:string,expiresIn:number){assert.equal(expiresIn,120);return `https://fake.r2.cloudflarestorage.com/${key}`;}
 async head(key:string){const value=this.objects.get(key);return value?{bytes:value.length,etag:createHash("sha256").update(value).digest("hex")}:null;}
 async read(key:string,max:number,etag:string){if(this.blockRead){const gate=this.blockRead;this.blockRead=null;gate.started.release();await gate.resume.promise;}const value=this.objects.get(key)!;assert.ok(value.length<=max);assert.equal(createHash("sha256").update(value).digest("hex"),etag);return value;}
 async put(key:string,body:Buffer){if(this.blockPut){const gate=this.blockPut;this.blockPut=null;gate.started.release();await gate.resume.promise;}if(this.failThumb&&key.endsWith("/thumb.webp")){this.failThumb=false;throw storageUnavailable();}this.objects.set(key,body);}
 async remove(key:string){if(this.failRemove)throw storageUnavailable();this.objects.delete(key);}
}

test("Gallery: scoped albums, private uploads, concurrency, recovery and cleanup",{skip:!process.env.TEST_MONGODB_URI,timeout:180000},async suite=>{
 const testDb=process.env.TEST_MONGODB_DB||"shaadisorted_test";assert.match(testDb,/^shaadisorted_test(?:_[a-z0-9]+)?$/i);assert.notEqual(testDb,process.env.MONGODB_DB);assert.notEqual(process.env.NODE_ENV,"production");
 process.env.MONGODB_URI=process.env.TEST_MONGODB_URI;process.env.MONGODB_DB=testDb;process.env.APP_ORIGIN="http://localhost:3000";process.env.EMAIL_ENABLED="false";process.env.RATE_LIMIT_IP_SECRET=randomBytes(32).toString("hex");process.env.TOKEN_ENCRYPTION_KEY=randomBytes(32).toString("hex");delete process.env.VERCEL;delete process.env.VERCEL_ENV;
 const c=await connectDatabase(),db=c.connection.db!,run=randomUUID(),users:Types.ObjectId[]=[],weddings:Types.ObjectId[]=[],storage=new FakeStorage();let instant=new Date();const g=createGalleryService(storage,()=>instant),advance=()=>{instant=new Date(instant.getTime()+360000);};
 const beforeUsage=await db.collection("providerUsage").findOne({_id:"r2:media"} as never),baseline={reservedBytes:Number(beforeUsage?.reservedBytes||0),storedBytes:Number(beforeUsage?.storedBytes||0)};
 let adminToken="",weddingId="";
 try{
  for(const plan of accessIndexPlan){if(!(await db.listCollections({name:plan.collection},{nameOnly:true}).hasNext()))await db.createCollection(plan.collection);for(const {key,...options}of plan.indexes)await db.collection(plan.collection).createIndex(key,options);}
  async function account(letter:string){const email=`gallery-${run}-${letter}@example.test`;await register({displayName:`Gallery ${letter}`,email,password:"Synthetic gallery workflow password"});const a=await login({email,password:"Synthetic gallery workflow password"});users.push(new Types.ObjectId(a.user.id));return a;}
  const a=await account("admin"),b=await account("organiser"),outsider=await account("outsider");adminToken=a.token;
  const w=(await createWedding(a.token,randomUUID(),{})).wedding,other=(await createWedding(outsider.token,randomUUID(),{})).wedding;weddingId=w.id;weddings.push(new Types.ObjectId(w.id),new Types.ObjectId(other.id));
  await db.collection("memberships").insertOne({weddingId:weddings[0],userId:users[1],role:"ORGANISER",status:"ACTIVE",version:0,joinedAt:new Date(),schemaVersion:1});
  const f=(await createFunction(a.token,w.id,randomUUID(),functionInputSchema.parse({name:"Engagement",startsAt:"2027-02-16T12:00:00Z"}))).item;
  const foreign=(await createFunction(outsider.token,other.id,randomUUID(),functionInputSchema.parse({name:"Other",startsAt:"2027-02-16T12:00:00Z"}))).item;
  const input={title:"Engagement memories",functionId:f.id},key=randomUUID();let albumId="",photoId="",uploadId="";
  // An empty gallery does not require R2 connectivity/configuration and is not an error.
  storage.enabled=false;
  try{assert.deepEqual(await g.listPhotos(a.token,w.id),{items:[],nextCursor:null});assert.deepEqual(await g.recovery(a.token,w.id),[]);}
  finally{storage.enabled=true;}
  const jpeg=await sharp({create:{width:16,height:8,channels:3,background:"#56354a"}}).jpeg().withMetadata({orientation:6}).toBuffer();
  async function pending(album:string|null=albumId){const data={uploadId:randomUUID(),albumId:album,contentType:"image/jpeg",sizeBytes:jpeg.length};const grant=await g.initiate(a.token,w.id,data);storage.objects.set(`weddings/${w.id}/pending/${data.uploadId}`,jpeg);return {data,grant};}
  await suite.test("album creation replays once; tenant relationships and forged API fields are denied",async()=>{
   const results=await Promise.all([g.createAlbum(a.token,w.id,key,input),g.createAlbum(a.token,w.id,key,{title:" Engagement memories ",functionId:f.id})]);albumId=results[0].item.id;assert.equal(results[1].item.id,albumId);assert.equal(results.filter(r=>!r.replayed).length,1);
   await assert.rejects(()=>g.createAlbum(a.token,w.id,key,{...input,title:"Changed"}),{status:409});await assert.rejects(()=>g.createAlbum(a.token,w.id,randomUUID(),{...input,functionId:foreign.id}),{code:"INVALID_FUNCTION"});await assert.rejects(()=>g.readAlbum(outsider.token,w.id,albumId),{status:404});
   const handler=createApiHandler(async()=>({allowed:true,retryAfter:0,headers:{"X-RateLimit-Limit":"300","X-RateLimit-Remaining":"299","X-RateLimit-Reset":"0"}}));const headers={Origin:"http://localhost:3000","Content-Type":"application/json",Cookie:`ss_session=${a.token}`};
   const forged=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/uploads`,{method:"POST",headers,body:JSON.stringify({uploadId:randomUUID(),contentType:"image/jpeg",sizeBytes:100,key:"arbitrary"})}));assert.equal(forged.status,422);
   const privateRead=await handler(new Request(`http://localhost:3000/api/weddings/${w.id}/albums`,{headers}));assert.equal(privateRead.status,200);assert.match(privateRead.headers.get("Cache-Control")||"",/no-store/);
  });
  await suite.test("album saves have one winner and default designation stays unique",async()=>{
   const saves=await Promise.allSettled([g.editAlbum(a.token,w.id,albumId,{title:"Version A",expectedVersion:0}),g.editAlbum(b.token,w.id,albumId,{title:"Version B",expectedVersion:0})]);assert.equal(saves.filter(r=>r.status==="fulfilled").length,1);assert.equal(saves.filter(r=>r.status==="rejected"&&r.reason.status===409).length,1);
   const general=(await g.options(a.token,w.id,"albums")).defaultAlbum!;await assert.rejects(()=>g.deleteAlbum(a.token,w.id,general.id,general.version),{code:"DEFAULT_ALBUM_REQUIRED"});const custom=(await g.createAlbum(a.token,w.id,randomUUID(),{title:"New default"})).item;await g.editAlbum(a.token,w.id,custom.id,{expectedVersion:0,isDefault:true});assert.equal(await db.collection("albums").countDocuments({weddingId:weddings[0],isDefault:true,status:"ACTIVE"}),1);assert.equal((await g.options(a.token,w.id,"albums")).defaultAlbum?.id,custom.id);
  });
  await suite.test("upload retries reserve once; concurrent completion publishes once with private safe output",async()=>{
   const data={uploadId:randomUUID(),albumId,contentType:"image/jpeg",sizeBytes:jpeg.length};uploadId=data.uploadId;
   const grants=await Promise.all([g.initiate(a.token,w.id,data),g.initiate(a.token,w.id,data)]);photoId=grants[0].photoId;assert.equal(grants[1].photoId,photoId);assert.equal(grants.filter(r=>!r.replayed).length,1);
   await assert.rejects(()=>g.initiate(a.token,w.id,{...data,sizeBytes:jpeg.length+1}),{status:409});await assert.rejects(()=>g.initiate(b.token,w.id,data),{status:404});await assert.rejects(()=>g.uploadStatus(outsider.token,other.id,uploadId),{status:404});
   storage.objects.set(`weddings/${w.id}/pending/${uploadId}`,jpeg);const gate={started:deferred(),resume:deferred()};storage.blockRead=gate;const first=g.complete(a.token,w.id,uploadId);await Promise.race([gate.started.promise,first.then(()=>{throw Error("Expected processing gate");})]);
   try{const competing=await g.complete(a.token,w.id,uploadId);assert.equal(competing.completed,false);}finally{gate.resume.release();}
   assert.equal((await first).completed,true);const result=await g.readPhoto(a.token,w.id,photoId);assert.equal(result.width,8);assert.equal(result.height,16);assert.ok(result.displayUrl);assert.equal("pendingKey" in result,false);assert.equal("uploadedBy" in result,false);assert.equal("attempts" in result,false);
   const metadata=await db.collection("photos").findOne({_id:new Types.ObjectId(photoId)});assert.equal(metadata?.uploadedBy.kind,"USER");assert.equal(String(metadata?.uploadedBy.userId),a.user.id);assert.equal(metadata?.schemaVersion,1);assert.equal(metadata?.usageState,"COMMITTED");assert.equal(metadata?.attempts.length,1);const settled=metadata?.accountedBytes;
   assert.ok((await g.recovery(a.token,w.id)).some(r=>r.id===photoId));assert.equal((await g.recovery(b.token,w.id)).find(r=>r.id===photoId)?.uploadId,null);
   const foreignAlbum=(await g.options(outsider.token,other.id,"albums")).defaultAlbum!;await assert.rejects(()=>g.movePhoto(a.token,w.id,photoId,{albumId:foreignAlbum.id,expectedVersion:result.version}),{status:404});await assert.rejects(()=>g.initiate(a.token,w.id,{uploadId:randomUUID(),albumId:foreignAlbum.id,contentType:"image/jpeg",sizeBytes:jpeg.length}),{status:404});
   assert.equal((await g.complete(a.token,w.id,uploadId)).completed,true);assert.equal((await g.initiate(a.token,w.id,data)).upload,null);assert.equal((await db.collection("photos").findOne({_id:new Types.ObjectId(photoId)}))?.accountedBytes,settled);
  });
  await suite.test("failed output and expired leases retain keys; stale processors cannot publish over a newer attempt",async()=>{
   const failed=await pending();storage.failThumb=true;await assert.rejects(()=>g.complete(a.token,w.id,failed.data.uploadId),{code:"MEDIA_UNAVAILABLE"});const unfinished=await db.collection("photos").findOne({_id:new Types.ObjectId(failed.grant.photoId)});assert.equal(unfinished?.status,"FAILED");assert.equal(unfinished?.attempts.length,1);assert.equal(unfinished?.usageState,"RESERVED");assert.equal((await g.complete(a.token,w.id,failed.data.uploadId)).completed,true);
   const stale=await pending(),gate={started:deferred(),resume:deferred()};storage.blockPut=gate;const first=g.complete(a.token,w.id,stale.data.uploadId);const rejected=assert.rejects(first,{code:"MEDIA_BUSY"});await Promise.race([gate.started.promise,first.then(()=>{throw Error("Expected write gate");},()=>{throw Error("Unexpected early failure");})]);
   instant=new Date(instant.getTime()+121000);try{const winner=await g.complete(a.token,w.id,stale.data.uploadId);assert.equal(winner.completed,true);}finally{gate.resume.release();}await rejected;
   const row=await db.collection("photos").findOne({_id:new Types.ObjectId(stale.grant.photoId)});assert.equal(row?.status,"READY");assert.equal(row?.attempts.length,2);assert.ok(row?.displayKey.includes(row?.publishedAttempt));advance();const cleaned=await g.cleanupPhoto(a.token,w.id,stale.grant.photoId);assert.equal(cleaned.completed,true);assert.ok(storage.objects.has(row!.displayKey));assert.equal(storage.objects.has(row!.attempts.find((x:{id:string})=>x.id!==row!.publishedAttempt).displayKey),false);
  });
  await suite.test("a different storage bucket does not break the gallery or sign foreign keys",async()=>{
   const filter={_id:new Types.ObjectId(photoId),weddingId:weddings[0]},originalView=storage.viewUrl;
   const row=await db.collection("photos").findOne(filter);assert.ok(row);
   await db.collection("photos").updateOne(filter,{$set:{storageId:"different-configured-bucket"}});
   let signedForeign=false;
   storage.viewUrl=async(key,expires)=>{if(key.includes(photoId)){signedForeign=true;throw Error("Foreign key must not be signed");}return originalView.call(storage,key,expires);};
   try{
    const page=await g.listPhotos(a.token,w.id),unavailable=page.items.find(p=>p.id===photoId);
    assert.equal(unavailable?.unavailableReason,"MEDIA_CONFIGURATION_CHANGED");assert.equal(unavailable?.displayUrl,null);assert.equal(unavailable?.thumbnailUrl,null);assert.equal(unavailable?.urlExpiresAt,null);
    assert.ok(page.items.some(p=>p.id!==photoId&&p.displayUrl&&p.unavailableReason===null));
    const detail=await g.readPhoto(a.token,w.id,photoId);assert.equal(detail.unavailableReason,"MEDIA_CONFIGURATION_CHANGED");
    const moved=await g.movePhoto(a.token,w.id,photoId,{albumId:detail.albumId,expectedVersion:detail.version});
    assert.equal(moved.unavailableReason,"MEDIA_CONFIGURATION_CHANGED");assert.equal(moved.version,detail.version+1);
    assert.equal(signedForeign,false);assert.equal("storageId" in unavailable!,false);
    await assert.rejects(()=>g.complete(a.token,w.id,uploadId),{code:"MEDIA_CONFIGURATION_CHANGED"});
    await assert.rejects(()=>g.listPhotos(outsider.token,w.id),{status:404});
   }finally{storage.viewUrl=originalView;await db.collection("photos").updateOne(filter,{$set:{storageId:row.storageId}});}
  });
  await suite.test("invalid bytes are never published; expired grants can finalise retained input",async()=>{
   const bad=await pending();storage.objects.set(`weddings/${w.id}/pending/${bad.data.uploadId}`,Buffer.alloc(jpeg.length));await assert.rejects(()=>g.complete(a.token,w.id,bad.data.uploadId),{code:"INVALID_IMAGE"});assert.equal((await g.uploadStatus(a.token,w.id,bad.data.uploadId)).canRetryCompletion,false);await assert.rejects(()=>g.readPhoto(a.token,w.id,bad.grant.photoId),{status:404});
   const expired=await pending();advance();const replay=await g.initiate(a.token,w.id,expired.data);assert.equal(replay.upload,null);assert.equal((await g.complete(a.token,w.id,expired.data.uploadId)).completed,true);
  });
  await suite.test("capacity admission is atomic and unconfigured storage preserves manual album planning",async()=>{
   const root=await db.collection("weddings").findOne({_id:weddings[0]});const originalLimit=root!.mediaUsage.limitBytes;await db.collection("weddings").updateOne({_id:weddings[0]},{$set:{"mediaUsage.limitBytes":root!.mediaUsage.reservedBytes+root!.mediaUsage.storedBytes+MAX_IMAGE_BYTES*4}});
   const results=await Promise.allSettled([g.initiate(a.token,w.id,{uploadId:randomUUID(),contentType:"image/jpeg",sizeBytes:jpeg.length}),g.initiate(a.token,w.id,{uploadId:randomUUID(),contentType:"image/jpeg",sizeBytes:jpeg.length})]);assert.equal(results.filter(r=>r.status==="fulfilled").length,1);assert.equal(results.filter(r=>r.status==="rejected"&&r.reason.code==="MEDIA_LIMIT_REACHED").length,1);await db.collection("weddings").updateOne({_id:weddings[0]},{$set:{"mediaUsage.limitBytes":originalLimit}});
   storage.enabled=false;try{assert.ok((await g.listAlbums(a.token,w.id)).items.length);await assert.rejects(()=>g.initiate(a.token,w.id,{uploadId:randomUUID(),contentType:"image/jpeg",sizeBytes:jpeg.length}),{code:"MEDIA_UNAVAILABLE"});}finally{storage.enabled=true;}
  });
  await suite.test("moves use versions; function/album deletion preserve photos and retained album receipts",async()=>{
   const target=(await g.options(a.token,w.id,"albums")).defaultAlbum!;const before=await g.readPhoto(a.token,w.id,photoId);const moves=await Promise.allSettled([g.movePhoto(a.token,w.id,photoId,{albumId:target.id,expectedVersion:before.version}),g.movePhoto(b.token,w.id,photoId,{albumId:target.id,expectedVersion:before.version})]);assert.equal(moves.filter(r=>r.status==="fulfilled").length,1);assert.equal(moves.filter(r=>r.status==="rejected"&&r.reason.status===409).length,1);
   let removed=await deleteFunction(a.token,w.id,f.id,0);for(let i=0;!removed.completed&&i<8;i++)removed=await continueDeletion(a.token,w.id,f.id);assert.equal(removed.completed,true);const a1=await g.readAlbum(a.token,w.id,albumId);assert.equal(a1.functionId,null);
   let deleting=await g.deleteAlbum(a.token,w.id,albumId,a1.version);for(let i=0;!deleting.completed&&i<5;i++)deleting=await g.continueAlbumDeletion(a.token,w.id,albumId);assert.equal(deleting.completed,true);assert.ok((await g.listPhotos(a.token,w.id)).items.length);await assert.rejects(()=>g.createAlbum(a.token,w.id,key,input),{status:404});
   const receipt=await db.collection("albumCreations").findOne({weddingId:weddings[0],requestId:key});assert.deepEqual(Object.keys(receipt!).sort(),["_id","weddingId","createdBy","requestId","fingerprint","albumId","createdAt"].sort());
  });
  await suite.test("deletion hides immediately, retains failed cleanup accounting, and cannot resurrect uploads",async()=>{
   const p=await g.readPhoto(a.token,w.id,photoId);storage.failRemove=true;const removal=await g.deletePhoto(a.token,w.id,photoId,p.version);assert.equal(removal.completed,false);assert.equal(removal.errorCode,"MEDIA_UNAVAILABLE");await assert.rejects(()=>g.readPhoto(a.token,w.id,photoId),{status:404});const retained=await db.collection("photos").findOne({_id:new Types.ObjectId(photoId)});assert.equal(retained?.usageState,"COMMITTED");assert.ok(retained?.displayKey);storage.failRemove=false;advance();assert.equal((await g.cleanupPhoto(a.token,w.id,photoId)).completed,true);assert.equal((await g.cleanupPhoto(a.token,w.id,photoId)).completed,true);
   await assert.rejects(()=>g.initiate(a.token,w.id,{uploadId,albumId,contentType:"image/jpeg",sizeBytes:jpeg.length}),{status:404});await db.collection("memberships").updateOne({weddingId:weddings[0],userId:users[1]},{$set:{status:"REVOKED"}});await assert.rejects(()=>g.listAlbums(b.token,w.id),{status:404});await assert.rejects(()=>g.complete(b.token,w.id,uploadId),{status:404});
  });
 }finally{
  try{
  storage.failRemove=false;storage.enabled=true;advance();
  if(adminToken&&weddingId){for(const p of await db.collection("photos").find({weddingId:weddings[0]}).toArray()){if(p.status!=="DELETED"){await g.deletePhoto(adminToken,weddingId,String(p._id),p.version);await g.cleanupPhoto(adminToken,weddingId,String(p._id));}}}
  const after=await db.collection("providerUsage").findOne({_id:"r2:media"} as never);assert.equal(after?.reservedBytes??0,baseline.reservedBytes);assert.equal(after?.storedBytes??0,baseline.storedBytes);assert.equal(storage.objects.size,0);
  }finally{
  for(const name of ["photos","albums","albumCreations","functions","functionCreations","notifications","guestLinks","memberships","weddingCreations"])await db.collection(name).deleteMany({weddingId:{$in:weddings}});
  await db.collection("weddings").deleteMany({_id:{$in:weddings}});await db.collection("sessions").deleteMany({userId:{$in:users}});await db.collection("users").deleteMany({_id:{$in:users}});await mongoose.disconnect();
  }
 }
});

test("real R2 signer restricts content type and length without making provider calls",async()=>{
 const keys=["R2_ACCOUNT_ID","R2_BUCKET","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY"] as const,old=keys.map(k=>process.env[k]);
 try{process.env.R2_ACCOUNT_ID="a".repeat(32);process.env.R2_BUCKET="synthetic-signing-test";process.env.R2_ACCESS_KEY_ID="b".repeat(32);process.env.R2_SECRET_ACCESS_KEY="c".repeat(64);const url=new URL(await r2Storage.uploadUrl("weddings/test/pending/test","image/jpeg",100,60));assert.equal(url.searchParams.get("X-Amz-Expires"),"60");assert.match(url.searchParams.get("X-Amz-SignedHeaders")||"",/content-length/);assert.match(url.searchParams.get("X-Amz-SignedHeaders")||"",/content-type/);}finally{keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});

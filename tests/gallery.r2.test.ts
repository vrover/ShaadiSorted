import assert from "node:assert/strict";
import {test} from "node:test";
import {randomUUID} from "node:crypto";
import {writeFileSync,unlinkSync,existsSync} from "node:fs";
import {Types} from "mongoose";
import sharp from "sharp";
import {r2Storage} from "../src/lib/media/storage.ts";
import {processImage} from "../src/lib/media/images.ts";

// Explicit opt-in only. No real guest photos, production bucket or database involved.
test("one tiny development R2 image: CORS, signed transfer, sanitised outputs, private viewing and cleanup",{skip:process.env.RUN_LIVE_R2_SMOKE!=="true",timeout:120000},async()=>{
 assert.equal(process.env.R2_BUCKET,"shaadisorted-media-dev");assert.notEqual(process.env.NODE_ENV,"production");assert.ok(r2Storage.ready());
 const root=`weddings/${new Types.ObjectId()}`,id=randomUUID(),keys=[`${root}/pending/${id}`,`${root}/photos/${id}/display.webp`,`${root}/photos/${id}/thumb.webp`],manifest=".env.gallery-smoke.local";
 assert.equal(existsSync(manifest),false,"A prior cleanup manifest needs review before another smoke test.");
 const image=await sharp({create:{width:16,height:8,channels:3,background:"#56354a"}}).jpeg().withMetadata({orientation:6}).toBuffer();writeFileSync(manifest,JSON.stringify({bucket:process.env.R2_BUCKET,keys}),{flag:"wx",mode:0o600});
 let stage="signing";
 try{
  const url=await r2Storage.uploadUrl(keys[0],"image/jpeg",image.length,60);stage="CORS";
  const cors=await fetch(url,{method:"OPTIONS",headers:{Origin:"http://127.0.0.1:3000","Access-Control-Request-Method":"PUT","Access-Control-Request-Headers":"content-type"},signal:AbortSignal.timeout(15000)});assert.ok(cors.ok);assert.equal(cors.headers.get("access-control-allow-origin"),"http://127.0.0.1:3000");
  stage="upload";const put=await fetch(url,{method:"PUT",headers:{"Content-Type":"image/jpeg"},body:image,signal:AbortSignal.timeout(15000)});assert.ok(put.ok);
  stage="validation";const head=await r2Storage.head(keys[0]);assert.equal(head?.bytes,image.length);const processed=await processImage(await r2Storage.read(keys[0],5*1024*1024,head!.etag),"image/jpeg");assert.equal(processed.width,8);assert.equal(processed.height,16);
  stage="outputs";await r2Storage.put(keys[1],processed.display);await r2Storage.put(keys[2],processed.thumbnail);
  stage="view";const view=await fetch(await r2Storage.viewUrl(keys[1],60),{signal:AbortSignal.timeout(15000)});assert.ok(view.ok);assert.match(view.headers.get("content-type")||"",/image\/webp/);assert.match(view.headers.get("cache-control")||"",/private/);const meta=await sharp(Buffer.from(await view.arrayBuffer())).metadata();assert.equal(meta.exif,undefined);
 }catch{throw new Error(`Development R2 smoke check failed during ${stage}; credential/provider details withheld. Cleanup manifest retained if removal fails.`);}
 finally{let clean=true;for(const key of keys){try{await r2Storage.remove(key);}catch{clean=false;}}if(clean)unlinkSync(manifest);assert.ok(clean,"Development R2 cleanup incomplete; retained ignored manifest identifies only synthetic test keys.");}
});

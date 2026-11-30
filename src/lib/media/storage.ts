import "server-only";
import {createHash} from "node:crypto";
import {S3Client,PutObjectCommand,GetObjectCommand,HeadObjectCommand,DeleteObjectCommand} from "@aws-sdk/client-s3";
import {getSignedUrl} from "@aws-sdk/s3-request-presigner";
import {getServerConfig} from "../config/server.ts";
import {ApiError} from "../http/errors.ts";

export interface GalleryStorage{
 ready():boolean;
 identity():string;
 uploadUrl(key:string,type:string,bytes:number,expiresIn:number):Promise<string>;
 viewUrl(key:string,expiresIn:number):Promise<string>;
 head(key:string):Promise<{bytes:number;etag:string}|null>;
 read(key:string,maxBytes:number,etag:string):Promise<Buffer>;
 put(key:string,body:Buffer):Promise<void>;
 remove(key:string):Promise<void>;
}
export const storageUnavailable=()=>new ApiError(503,"MEDIA_UNAVAILABLE","Photo storage is temporarily unavailable. Please try again later.",true);
function client(){const c=getServerConfig();if(!c.R2_ACCOUNT_ID||!c.R2_BUCKET||!c.R2_ACCESS_KEY_ID||!c.R2_SECRET_ACCESS_KEY)throw storageUnavailable();return {bucket:c.R2_BUCKET,s3:new S3Client({region:"auto",endpoint:`https://${c.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,credentials:{accessKeyId:c.R2_ACCESS_KEY_ID,secretAccessKey:c.R2_SECRET_ACCESS_KEY},requestChecksumCalculation:"WHEN_REQUIRED",responseChecksumValidation:"WHEN_REQUIRED",maxAttempts:1})};}
async function safe<T>(f:()=>Promise<T>){try{return await f();}catch(e){if(e instanceof ApiError)throw e;throw storageUnavailable();}}
export const r2Storage:GalleryStorage={
 ready(){const c=getServerConfig();return !!(c.R2_ACCOUNT_ID&&c.R2_BUCKET&&c.R2_ACCESS_KEY_ID&&c.R2_SECRET_ACCESS_KEY);},
 identity(){const c=getServerConfig();return createHash("sha256").update(`${c.R2_ACCOUNT_ID}:${c.R2_BUCKET}`).digest("hex");},
 uploadUrl:(key,type,bytes,expiresIn)=>safe(async()=>{const {s3,bucket}=client();return getSignedUrl(s3,new PutObjectCommand({Bucket:bucket,Key:key,ContentType:type,ContentLength:bytes}),{expiresIn,signableHeaders:new Set(["content-type","content-length"])});}),
 viewUrl:(key,expiresIn)=>safe(async()=>{const {s3,bucket}=client();return getSignedUrl(s3,new GetObjectCommand({Bucket:bucket,Key:key,ResponseCacheControl:"private, no-store"}),{expiresIn});}),
 head:async key=>{const {s3,bucket}=client();try{const r=await s3.send(new HeadObjectCommand({Bucket:bucket,Key:key}),{abortSignal:AbortSignal.timeout(15000)});return {bytes:r.ContentLength??0,etag:r.ETag||""};}catch(e){if((e as {$metadata?:{httpStatusCode?:number}}).$metadata?.httpStatusCode===404)return null;throw storageUnavailable();}},
 read:(key,maxBytes,etag)=>safe(async()=>{const {s3,bucket}=client();const r=await s3.send(new GetObjectCommand({Bucket:bucket,Key:key,IfMatch:etag}),{abortSignal:AbortSignal.timeout(15000)});if(!r.Body||!r.ContentLength||r.ContentLength>maxBytes)throw new ApiError(422,"INVALID_IMAGE","The uploaded image exceeds the supported size.");const parts:Buffer[]=[];let size=0;try{for await(const part of r.Body as AsyncIterable<Uint8Array>){size+=part.length;if(size>maxBytes)throw new ApiError(422,"INVALID_IMAGE","The uploaded image exceeds the supported size.");parts.push(Buffer.from(part));}}finally{const body=r.Body as {destroy?:()=>void};body.destroy?.();}return Buffer.concat(parts);}),
 put:(key,body)=>safe(async()=>{const {s3,bucket}=client();await s3.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:body,ContentType:"image/webp",CacheControl:"private, no-store"}),{abortSignal:AbortSignal.timeout(15000)});}),
 remove:key=>safe(async()=>{const {s3,bucket}=client();await s3.send(new DeleteObjectCommand({Bucket:bucket,Key:key}),{abortSignal:AbortSignal.timeout(15000)});}),
};

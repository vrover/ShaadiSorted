import "server-only";
import sharp from "sharp";
import {ApiError} from "../http/errors.ts";
import {MAX_IMAGE_BYTES,MAX_IMAGE_PIXELS} from "../../modules/gallery/schemas.ts";

export async function processImage(bytes:Buffer,declaredType:string){
 try{
  if(!bytes.length||bytes.length>MAX_IMAGE_BYTES)throw Error();
  const jpeg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff,png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),webp=bytes.subarray(0,4).toString()==="RIFF"&&bytes.subarray(8,12).toString()==="WEBP";
  if(!(declaredType==="image/jpeg"&&jpeg||declaredType==="image/png"&&png||declaredType==="image/webp"&&webp))throw Error();
  const options={limitInputPixels:MAX_IMAGE_PIXELS,failOn:"warning" as const};
  const meta=await sharp(bytes,options).metadata(),expected={"image/jpeg":"jpeg","image/png":"png","image/webp":"webp"}[declaredType];
  if(!expected||meta.format!==expected||!meta.width||!meta.height||meta.width*meta.height>MAX_IMAGE_PIXELS||(meta.pages??1)!==1)throw Error();
  const display=await sharp(bytes,options).rotate().resize({width:2048,height:2048,fit:"inside",withoutEnlargement:true}).webp({quality:80}).timeout({seconds:15}).toBuffer({resolveWithObject:true});
  const thumbnail=await sharp(display.data).resize({width:400,height:400,fit:"inside",withoutEnlargement:true}).webp({quality:72}).timeout({seconds:15}).toBuffer();
  if(display.data.length+thumbnail.length>MAX_IMAGE_BYTES)throw Error();
  return {display:display.data,thumbnail,width:display.info.width,height:display.info.height};
 }catch{throw new ApiError(422,"INVALID_IMAGE","Choose a valid, non-animated JPEG, PNG or WebP image up to 5 MiB and 32 megapixels.");}
}

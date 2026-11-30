"use client";
export class GalleryRequestError extends Error{public status:number;public code:string;constructor(message:string,status:number,code:string){super(message);this.status=status;this.code=code;}}
export async function request<T>(url:string,method="GET",body?:unknown,headers?:Record<string,string>,timeout=25000):Promise<{data:T;status:number}>{
 const response=await fetch(url,{method,headers:{...(body===undefined?{}:{"Content-Type":"application/json"}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:"no-store",signal:AbortSignal.timeout(timeout)});
 const reply=await response.json();if(!response.ok)throw new GalleryRequestError(reply.error?.message||"Couldn’t complete that action. Please try again.",response.status,reply.error?.code||"REQUEST_FAILED");return {data:reply.data,status:response.status};
}
export function errorMessage(e:unknown){return e instanceof GalleryRequestError?e.message:"We couldn’t confirm that action. Check the latest saved state before trying again.";}

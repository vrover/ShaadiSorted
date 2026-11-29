import {z} from "zod";
const id=z.string().regex(/^[a-f0-9]{24}$/i,"Choose a valid function.").transform(v=>v.toLowerCase());
export const vendorStatus=z.enum(["SHORTLISTED","CONTACTED","BOOKED","CANCELLED"]);
export const vendorCategory=z.enum(["VENUE","CATERING","PHOTOGRAPHY","VIDEOGRAPHY","MAKEUP","MEHENDI","DECORATION","ENTERTAINMENT","OTHER"]);
export const statusLabels={SHORTLISTED:"Shortlisted",CONTACTED:"Contacted",BOOKED:"Booked",CANCELLED:"Cancelled"};
export const categoryLabels={VENUE:"Venue",CATERING:"Catering",PHOTOGRAPHY:"Photography",VIDEOGRAPHY:"Videography",MAKEUP:"Makeup",MEHENDI:"Mehendi",DECORATION:"Decoration",ENTERTAINMENT:"Entertainment",OTHER:"Other"};
const optionalText=(max:number)=>z.string().trim().max(max).nullable().transform(v=>v||null).default(null);
const link=optionalText(2048).refine(v=>{if(!v)return true;try{const url=new URL(v);return url.protocol==="https:"&&!url.username&&!url.password;}catch{return false;}},"Enter a valid HTTPS link.");
export const vendorCreateSchema=z.strictObject({
 displayName:z.string().trim().min(1,"Enter a business name.").max(200),category:vendorCategory,
 contactPerson:optionalText(120),phone:optionalText(40).refine(v=>!v||(/^[+0-9().\-\sx#]+$/i.test(v)&&(v.match(/\d/g)||[]).length>=3),"Enter a valid phone number."),
 email:optionalText(320).refine(v=>!v||z.email().safeParse(v).success,"Enter a valid email address."),websiteUrl:link,mapUrl:link,
 functionIds:z.array(id).max(100,"Choose no more than 100 functions.").refine(v=>new Set(v).size===v.length,"Choose each function once.").transform(v=>[...v].sort()).default([]),
 status:vendorStatus.default("SHORTLISTED"),internalNotes:z.string().trim().max(4000).default(""),
});
export const vendorPatchSchema=z.strictObject({
 displayName:vendorCreateSchema.shape.displayName.optional(),category:vendorCategory.optional(),
 contactPerson:vendorCreateSchema.shape.contactPerson.removeDefault().optional(),phone:vendorCreateSchema.shape.phone.removeDefault().optional(),email:vendorCreateSchema.shape.email.removeDefault().optional(),
 websiteUrl:link.removeDefault().optional(),mapUrl:link.removeDefault().optional(),functionIds:vendorCreateSchema.shape.functionIds.removeDefault().optional(),status:vendorStatus.optional(),internalNotes:vendorCreateSchema.shape.internalNotes.removeDefault().optional(),expectedVersion:z.number().int().nonnegative(),
});
export const vendorListSchema=z.strictObject({cursor:id.optional(),category:vendorCategory.optional(),status:vendorStatus.optional(),functionId:z.union([id,z.literal("none")]).optional(),q:z.string().trim().max(120).optional()});
export const vendorOptionsSchema=z.strictObject({cursor:id.optional()});
export type VendorInput=z.output<typeof vendorCreateSchema>;
export type VendorQuery=z.output<typeof vendorListSchema>;
export type FunctionChoice={id:string;label:string};
export type FunctionChoices={items:FunctionChoice[];nextCursor:string|null};
export type VendorDTO=VendorInput&{id:string;version:number;functions:FunctionChoice[]};

import {z} from "zod";
export const householdIdSchema=z.string().regex(/^[a-f0-9]{24}$/i,"Choose a valid record.").transform(v=>v.toLowerCase());
const text=(max:number)=>z.string().trim().max(max).nullable().transform(v=>v||null).default(null);
export const householdFields=z.strictObject({
 displayName:z.string().trim().min(1,"Enter a household name.").max(120),primaryContactName:z.string().trim().min(1,"Enter a primary contact name.").max(120),
 email:text(320).refine(v=>!v||z.email().safeParse(v).success,"Enter a valid email address."),phone:text(32).refine(v=>!v||(/^[+0-9().\-\sx#]+$/i.test(v)&&(v.match(/\d/g)||[]).length>=3),"Enter a valid phone number."),group:text(80),
});
export const householdCreateSchema=householdFields.extend({invitedFunctionIds:z.array(householdIdSchema).max(100,"Choose no more than 100 functions.").refine(v=>new Set(v).size===v.length,"Choose each function once.").transform(v=>[...v].sort()).default([])});
export const householdPatchSchema=z.strictObject({displayName:householdFields.shape.displayName.optional(),primaryContactName:householdFields.shape.primaryContactName.optional(),email:householdFields.shape.email.removeDefault().optional(),phone:householdFields.shape.phone.removeDefault().optional(),group:householdFields.shape.group.removeDefault().optional(),expectedVersion:z.number().int().nonnegative()});
export const eligibilitySchema=z.strictObject({invited:z.boolean(),expectedVersion:z.number().int().nonnegative().nullable()}).refine(v=>v.expectedVersion!==null||v.invited,{message:"New invitation records must be invited."});
export const householdListSchema=z.strictObject({cursor:householdIdSchema.optional(),q:z.string().trim().max(120).optional(),group:z.string().trim().min(1).max(80).optional(),ungrouped:z.literal("true").optional(),functionId:z.union([householdIdSchema,z.literal("none")]).optional()}).refine(v=>!v.group||!v.ungrouped,{message:"Choose a group or Not grouped."});
export const householdOptionsSchema=z.strictObject({kind:z.enum(["functions","groups"]),householdId:householdIdSchema.optional(),cursor:z.string().min(1).max(80).optional()}).refine(v=>v.kind!=="functions"||!v.cursor||householdIdSchema.safeParse(v.cursor).success,{message:"Invalid function cursor."});
export type HouseholdFields=z.output<typeof householdFields>;
export type HouseholdInput=z.output<typeof householdCreateSchema>;
export type HouseholdQuery=z.output<typeof householdListSchema>;
export type FunctionChoice={id:string;label:string;invited:boolean;version:number|null};
export type HouseholdOptions={items:FunctionChoice[];nextCursor:string|null};
export type HouseholdDTO=HouseholdFields&{id:string;version:number;functions:FunctionChoice[]};

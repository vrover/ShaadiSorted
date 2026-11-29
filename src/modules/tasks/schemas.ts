import { z } from "zod";
const id = z.string().regex(/^[a-f0-9]{24}$/i, "Choose a valid item.").transform(v => v.toLowerCase());
export const taskStatus = z.enum(["TODO", "IN_PROGRESS", "COMPLETED"]);
export const taskPriority = z.enum(["LOW", "MEDIUM", "HIGH"]);
const instant = z.iso.datetime({offset:true}).transform(v => new Date(v).toISOString());
export const taskCreateSchema = z.strictObject({
  title: z.string().trim().min(1, "Enter a task title.").max(200),
  description: z.string().trim().max(4000).default(""),
  functionId: id.nullable().default(null), assigneeId: id.nullable().default(null),
  dueAt: instant.nullable().default(null), priority: taskPriority.default("MEDIUM"), status: taskStatus.default("TODO"),
});
export const taskPatchSchema = z.strictObject({
  title:taskCreateSchema.shape.title.optional(),
  description:taskCreateSchema.shape.description.removeDefault().optional(),
  functionId:taskCreateSchema.shape.functionId.removeDefault().optional(),
  assigneeId:taskCreateSchema.shape.assigneeId.removeDefault().optional(),
  dueAt:taskCreateSchema.shape.dueAt.removeDefault().optional(),
  priority:taskPriority.optional(),status:taskStatus.optional(),expectedVersion:z.number().int().nonnegative(),
});
export const taskListSchema = z.strictObject({
  cursor:id.optional(), status:taskStatus.optional(), priority:taskPriority.optional(),
  assigneeId:z.union([id,z.literal("me"),z.literal("none")]).optional(),
  functionId:z.union([id,z.literal("none")]).optional(), overdue:z.enum(["true","false"]).optional(),
  dueFrom:instant.optional(), dueTo:instant.optional(),
}).refine(v=>!v.dueFrom||!v.dueTo||v.dueFrom<=v.dueTo,{path:["dueTo"],message:"The end of the range must follow its start."});
export const optionQuerySchema = z.strictObject({kind:z.enum(["members","functions"]),cursor:id.optional()});
export type TaskInput = z.output<typeof taskCreateSchema>;
export type TaskQuery = z.output<typeof taskListSchema>;
export type Choice = {id:string;label:string};
export type TaskDTO = TaskInput & {
  id:string; version:number; completedAt:string|null; overdue:boolean;
  assigneeName:string|null; assigneeInactive:boolean; functionName:string|null;
};
export const statusLabels = {TODO:"To do",IN_PROGRESS:"In progress",COMPLETED:"Completed"};
export const priorityLabels = {LOW:"Low",MEDIUM:"Medium",HIGH:"High"};

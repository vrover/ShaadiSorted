import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {readTask,taskOptions} from "@/modules/tasks/service";
import {TaskForm} from "@/modules/tasks/ui";
export const metadata={title:"Edit task"};
export default async function EditTask({params}:{params:Promise<{weddingId:string;taskId:string}>}){const {weddingId,taskId}=await params;const [c,item,members,functions]=await Promise.all([planningRead(t=>readWeddingContext(t,weddingId)),planningRead(t=>readTask(t,weddingId,taskId)),planningRead(t=>taskOptions(t,weddingId,"members")),planningRead(t=>taskOptions(t,weddingId,"functions"))]);return c&&item&&members&&functions?<><h1>Edit task</h1><TaskForm key={item.version} weddingId={weddingId} timezone={c.wedding.timezone} item={item} members={members} functions={functions}/></>:<AccountUnavailable/>;}

import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {taskOptions} from "@/modules/tasks/service";
import {TaskForm} from "@/modules/tasks/ui";
export const metadata={title:"Add task"};
export default async function NewTask({params}:{params:Promise<{weddingId:string}>}){const {weddingId}=await params;const [c,members,functions]=await Promise.all([planningRead(t=>readWeddingContext(t,weddingId)),planningRead(t=>taskOptions(t,weddingId,"members")),planningRead(t=>taskOptions(t,weddingId,"functions"))]);return c&&members&&functions?<><h1>Add task</h1><TaskForm weddingId={weddingId} timezone={c.wedding.timezone} members={members} functions={functions}/></>:<AccountUnavailable/>;}

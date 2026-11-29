import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {taskOptions} from "@/modules/tasks/service";
import {TaskForm} from "@/modules/tasks/ui";
export const metadata={title:"Add task"};
export default async function NewTask({params}:{params:Promise<{weddingId:string}>}){const {weddingId}=await params;const c=await planningRead(t=>readWeddingContext(t,weddingId));if(!c)return <AccountUnavailable/>;const members=await planningRead(t=>taskOptions(t,weddingId,"members")),functions=await planningRead(t=>taskOptions(t,weddingId,"functions"));return members&&functions?<><h1>Add task</h1><TaskForm weddingId={weddingId} timezone={c.wedding.timezone} members={members} functions={functions}/></>:<AccountUnavailable/>;}

import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {FunctionForm} from "@/modules/functions/ui";
export const metadata={title:"Add function"};
export default async function NewFunction({params}:{params:Promise<{weddingId:string}>}){const {weddingId}=await params;const c=await planningRead(t=>readWeddingContext(t,weddingId));return c?<><h1>Add function</h1><FunctionForm weddingId={weddingId} timezone={c.wedding.timezone}/></>:<AccountUnavailable/>;}

import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {readFunction} from "@/modules/functions/service";
import {FunctionForm} from "@/modules/functions/ui";
export const metadata={title:"Edit function"};
export default async function Edit({params}:{params:Promise<{weddingId:string;functionId:string}>}){const {weddingId,functionId}=await params;const [c,item]=await Promise.all([planningRead(t=>readWeddingContext(t,weddingId)),planningRead(t=>readFunction(t,weddingId,functionId))]);return c&&item?<><h1>Edit function</h1><FunctionForm key={item.version} weddingId={weddingId} timezone={c.wedding.timezone} item={item}/></>:<AccountUnavailable/>;}

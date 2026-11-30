import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {householdOptions} from "@/modules/households/service";
import {HouseholdForm} from "@/modules/households/ui";
export const metadata={title:"Add household"};
export default async function HouseholdFormPage({params}:{params:Promise<{weddingId:string}>}){
 const {weddingId}=await params;

 const functions=await planningRead(t=>householdOptions(t,weddingId,"functions",undefined,undefined)),groups=await planningRead(t=>householdOptions(t,weddingId,"groups"));if(!functions||!groups)return <AccountUnavailable/>;
 return <><h1>Add household</h1><HouseholdForm weddingId={weddingId} functions={functions} groups={groups}/></>;
}

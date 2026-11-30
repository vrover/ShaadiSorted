import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readHousehold,householdOptions} from "@/modules/households/service";
import {HouseholdForm} from "@/modules/households/ui";
export const metadata={title:"Edit household"};
export default async function HouseholdFormPage({params}:{params:Promise<{weddingId:string;householdId:string}>}){
 const {weddingId,householdId}=await params;
 const [item,functions,groups]=await Promise.all([planningRead(t=>readHousehold(t,weddingId,householdId)),planningRead(t=>householdOptions(t,weddingId,"functions",undefined,householdId)),planningRead(t=>householdOptions(t,weddingId,"groups"))]);if(!item||!functions||!groups)return <AccountUnavailable/>;
 return <><h1>Edit household</h1><HouseholdForm key={item.version} item={item} weddingId={weddingId} functions={functions} groups={groups}/></>;
}

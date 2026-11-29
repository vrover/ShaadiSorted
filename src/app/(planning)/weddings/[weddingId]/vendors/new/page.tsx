import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {vendorFunctionOptions} from "@/modules/vendors/service";
import {VendorForm} from "@/modules/vendors/ui";
export const metadata={title:"Add vendor"};
export default async function VendorFormPage({params}:{params:Promise<{weddingId:string}>}){
 const {weddingId}=await params,c=await planningRead(t=>readWeddingContext(t,weddingId));if(!c)return <AccountUnavailable/>;

 const functions=await planningRead(t=>vendorFunctionOptions(t,weddingId));if(!functions)return <AccountUnavailable/>;
 return <><h1>Add vendor</h1><VendorForm weddingId={weddingId} functions={functions}/></>;
}

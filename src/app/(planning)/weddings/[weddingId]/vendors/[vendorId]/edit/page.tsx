import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {readVendor,vendorFunctionOptions} from "@/modules/vendors/service";
import {VendorForm} from "@/modules/vendors/ui";
export const metadata={title:"Edit vendor"};
export default async function VendorFormPage({params}:{params:Promise<{weddingId:string;vendorId:string}>}){
 const {weddingId,vendorId}=await params,c=await planningRead(t=>readWeddingContext(t,weddingId));if(!c)return <AccountUnavailable/>;
 const item=await planningRead(t=>readVendor(t,weddingId,vendorId));if(!item)return <AccountUnavailable/>;
 const functions=await planningRead(t=>vendorFunctionOptions(t,weddingId));if(!functions)return <AccountUnavailable/>;
 return <><h1>Edit vendor</h1><VendorForm key={item.version} item={item} weddingId={weddingId} functions={functions}/></>;
}

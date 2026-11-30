import Link from "next/link";
import {OverlayBackLink} from "@/components/forms/form-overlay";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readHousehold} from "@/modules/households/service";
import {HouseholdDelete} from "@/modules/households/ui";
import styles from "@/modules/households/households.module.css";
export const metadata={title:"Household details"};
export default async function Details({params}:{params:Promise<{weddingId:string;householdId:string}>}){
 const {weddingId,householdId}=await params,item=await planningRead(t=>readHousehold(t,weddingId,householdId));if(!item)return <AccountUnavailable/>;const base=`/weddings/${weddingId}/households`;
 return <><OverlayBackLink href={base}>← Guests</OverlayBackLink><h1>{item.displayName}</h1><p>{item.group||"Not grouped"}</p><Link className="button" href={`${base}/${item.id}/edit`}>Edit household</Link><div className={styles.detail}><section className={styles.card}><h2>Primary contact</h2><dl><dt>Name</dt><dd>{item.primaryContactName}</dd><dt>Email</dt><dd>{item.email||"No email added"}</dd><dt>Phone</dt><dd>{item.phone||"No phone added"}</dd></dl></section><section className={styles.card}><h2>Invited functions</h2>{item.functions.length?<ul>{item.functions.map(f=><li key={f.id}><Link className="text-link" href={`/weddings/${weddingId}/functions/${f.id}`}>{f.label}</Link></li>)}</ul>:<p>No functions selected. This household is not currently invited to any function.</p>}</section></div><HouseholdDelete key={item.version} weddingId={weddingId} item={item}/></>;
}

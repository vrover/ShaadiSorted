import Link from "next/link";
import {OverlayBackLink} from "@/components/forms/form-overlay";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readVendor} from "@/modules/vendors/service";
import {categoryLabels,statusLabels} from "@/modules/vendors/schemas";
import {VendorDelete} from "@/modules/vendors/ui";
import styles from "@/modules/vendors/vendors.module.css";
export const metadata={title:"Vendor details"};
export default async function VendorDetails({params}:{params:Promise<{weddingId:string;vendorId:string}>}){
 const {weddingId,vendorId}=await params,item=await planningRead(t=>readVendor(t,weddingId,vendorId));if(!item)return <AccountUnavailable/>;const base=`/weddings/${weddingId}/vendors`;
 return <><OverlayBackLink href={base}>← Vendors</OverlayBackLink><h1>{item.displayName}</h1><p>{categoryLabels[item.category]} · <span className={`${styles.badge} ${styles[item.status]}`}>{statusLabels[item.status]}</span></p><Link className="button" href={`${base}/${item.id}/edit`}>Edit vendor</Link><div className={styles.detail}>
  <section className={styles.card}><h2>Contact information</h2><dl><dt>Contact person</dt><dd>{item.contactPerson||"Not added"}</dd><dt>Phone</dt><dd>{item.phone||"Not added"}</dd><dt>Email</dt><dd>{item.email||"Not added"}</dd><dt>Website</dt><dd>{item.websiteUrl?<a href={item.websiteUrl} target="_blank" rel="noreferrer">Open website ↗</a>:"Not added"}</dd><dt>Map</dt><dd>{item.mapUrl?<a href={item.mapUrl} target="_blank" rel="noreferrer">Open map ↗</a>:"Not added"}</dd></dl></section>
  <section className={styles.card}><h2>Function associations</h2>{item.functions.length?<ul>{item.functions.map(f=><li key={f.id}>{f.label==="Function unavailable"?f.label:<Link className="text-link" href={`/weddings/${weddingId}/functions/${f.id}`}>{f.label}</Link>}</li>)}</ul>:<p>Wedding-wide — no specific functions.</p>}</section>
  <section className={styles.card}><h2>Private notes</h2><p className={styles.hint}>Only visible to your planning team.</p><p className={styles.notes}>{item.internalNotes||"No notes added."}</p></section>
 </div><VendorDelete key={item.version} weddingId={weddingId} item={item}/></>;
}

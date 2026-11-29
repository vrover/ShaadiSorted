import Link from "next/link";
import {RecordActions} from "@/components/layout/record-actions";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {listVendors,vendorFunctionOptions} from "@/modules/vendors/service";
import {vendorListSchema,categoryLabels,statusLabels,type VendorQuery} from "@/modules/vendors/schemas";
import {VendorFilters} from "@/modules/vendors/ui";
import styles from "@/modules/vendors/vendors.module.css";
export const metadata={title:"Vendors"};
export default async function Vendors({params,searchParams}:{params:Promise<{weddingId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {weddingId}=await params,raw=await searchParams,base=`/weddings/${weddingId}/vendors`;
 // Authorise before rendering even an invalid-filter result.
 const resultQuery=vendorListSchema.safeParse(raw),query=resultQuery.success?resultQuery.data:{};
 const result=await planningRead(t=>listVendors(t,weddingId,query));if(!result)return <AccountUnavailable/>;
 if(!resultQuery.success)return <><h1>Check your filters</h1><p>Choose valid filters and a search of up to 120 characters.</p><Link href={base}>Clear filters</Link></>;
 const choices=await planningRead(t=>vendorFunctionOptions(t,weddingId));if(!choices)return <AccountUnavailable/>;
 const href=(q:VendorQuery)=>`${base}?${new URLSearchParams(Object.fromEntries(Object.entries(q).filter(([,v])=>v!==undefined&&v!=="").map(([k,v])=>[k,String(v)])))}`;
 const active=Object.entries(query).filter(([k,v])=>k!=="cursor"&&!!v).map(([key,value])=>{
  const label=key==="category"?categoryLabels[query.category!]:key==="status"?statusLabels[query.status!]:key==="q"?`Search: ${value}`:value==="none"?"Wedding-wide":choices.items.find(f=>f.id===value)?.label||"Selected function";
  const next={...query};delete next.cursor;delete next[key as keyof VendorQuery];return {key,label,href:href(next)};
 });
 return <><header className={styles.pageHeader}><div><p className="eyebrow">Your wedding</p><h1>Vendors</h1><p>Keep your wedding partners and their details together.</p></div><Link className="button" href={`${base}/new`}>+ Add vendor</Link></header>
  <VendorFilters key={JSON.stringify(query)} weddingId={weddingId} query={query} functions={choices}/>
  {active.length>0&&<div className={styles.chips} aria-label="Applied filters"><span className={styles.hint}>Filtered by</span>{active.map(f=><Link key={f.key} href={f.href} aria-label={`Remove filter: ${f.label}`}>{f.label} <span aria-hidden="true">×</span></Link>)}</div>}
  {result.items.length?<div className={styles.tableWrap}><table className={styles.table} role="table"><caption>{result.items.length} {result.items.length===1?"vendor":"vendors"} on this page · Order added</caption><thead><tr><th scope="col">Vendor</th><th scope="col">Contact</th><th scope="col">Functions</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>{result.items.map(item=><tr key={item.id}><th scope="row" className={styles.vendorTitle}><Link href={`${base}/${item.id}`}>{item.displayName}</Link><span>{categoryLabels[item.category]}</span></th><td data-label="Contact"><div className={styles.contact}>{item.contactPerson&&<span>{item.contactPerson}</span>}{item.phone&&<span>{item.phone}</span>}{item.email&&<span>{item.email}</span>}{!item.contactPerson&&!item.phone&&!item.email&&<span className={styles.hint}>No contact details added</span>}</div></td><td data-label="Functions"><div className={styles.associations}>{item.functions.length?item.functions.map(f=>f.label==="Function unavailable"?<span className={styles.association} key={f.id}>{f.label}</span>:<Link className={styles.association} key={f.id} href={`/weddings/${weddingId}/functions/${f.id}`}>{f.label}</Link>):<span className={styles.hint}>Wedding-wide</span>}</div></td><td data-label="Status"><span className={`${styles.badge} ${styles[item.status]}`}>{statusLabels[item.status]}</span></td><td data-label="Actions"><RecordActions href={`${base}/${item.id}`} name={item.displayName}/></td></tr>)}</tbody></table></div>:<section className={`${styles.card} ${styles.empty}`}><h2>{active.length?"No vendors match your filters.":"No vendors yet."}</h2><p>{active.length?"Try another search or clear your filters.":"Add your first vendor to keep their details in one place."}</p>{active.length>0&&<Link className="text-link" href={base}>Clear filters</Link>}</section>}
  {result.nextCursor&&<div className={styles.pagination}><Link className="text-link" href={href({...query,cursor:result.nextCursor})}>More vendors →</Link></div>}
 </>;
}

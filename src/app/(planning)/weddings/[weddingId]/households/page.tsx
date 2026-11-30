import Link from "next/link";
import {RecordActions} from "@/components/layout/record-actions";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {listHouseholds,householdOptions} from "@/modules/households/service";
import {householdListSchema,type HouseholdQuery} from "@/modules/households/schemas";
import {HouseholdFilters,ContinueHouseholdDeletion} from "@/modules/households/ui";
import styles from "@/modules/households/households.module.css";
export const metadata={title:"Guests"};
export default async function Households({params,searchParams}:{params:Promise<{weddingId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {weddingId}=await params,raw=await searchParams,base=`/weddings/${weddingId}/households`,parsed=householdListSchema.safeParse(raw),query=parsed.success?parsed.data:{};
 const result=await planningRead(t=>listHouseholds(t,weddingId,query));if(!result)return <AccountUnavailable/>;
 if(!parsed.success)return <><h1>Check your filters</h1><p>Choose valid filters and a search of up to 120 characters.</p><Link href={base}>Clear filters</Link></>;
 const [functions,groups]=await Promise.all([planningRead(t=>householdOptions(t,weddingId,"functions")),planningRead(t=>householdOptions(t,weddingId,"groups"))]);if(!functions||!groups)return <AccountUnavailable/>;
 const href=(q:HouseholdQuery)=>`${base}?${new URLSearchParams(Object.fromEntries(Object.entries(q).filter(([,v])=>v!==undefined&&v!=="").map(([k,v])=>[k,String(v)])))}`;
 const active=Object.entries(query).filter(([k,v])=>k!=="cursor"&&!!v).map(([key,value])=>{const label=key==="q"?`Search: ${value}`:key==="group"?`Group: ${value}`:key==="ungrouped"?"Not grouped":value==="none"?"No functions selected":functions.items.find(f=>f.id===value)?.label||"Selected function";const next={...query};delete next.cursor;delete next[key as keyof HouseholdQuery];return {key,label,href:href(next)};});
 return <><header className={styles.pageHeader}><div><p className="eyebrow">Your wedding</p><h1>Guests</h1><p>Keep your households and their invitations together.</p></div><Link className="button" href={`${base}/new`}>+ Add household</Link></header>
  <HouseholdFilters key={JSON.stringify(query)} weddingId={weddingId} query={query} functions={functions} groups={groups}/>
  {active.length>0&&<div className={styles.chips} aria-label="Applied filters"><span className={styles.hint}>Filtered by</span>{active.map(f=><Link key={f.key} href={f.href} aria-label={`Remove filter: ${f.label}`}>{f.label} <span aria-hidden="true">×</span></Link>)}</div>}
  {result.deleting.map(h=><ContinueHouseholdDeletion key={h.id} weddingId={weddingId} {...h}/>)}
  {result.items.length?<div className={styles.tableWrap}><table className={styles.table} role="table"><caption>{result.items.length} {result.items.length===1?"household":"households"} on this page · Order added</caption><thead><tr><th scope="col">Household</th><th scope="col">Primary contact</th><th scope="col">Group</th><th scope="col">Invited functions</th><th scope="col">Actions</th></tr></thead><tbody>{result.items.map(h=><tr key={h.id}><th scope="row" className={styles.householdTitle}><Link href={`${base}/${h.id}`}>{h.displayName}</Link></th><td data-label="Primary contact"><div className={styles.contact}><span>{h.primaryContactName}</span>{h.email&&<span>{h.email}</span>}{h.phone&&<span>{h.phone}</span>}{!h.email&&!h.phone&&<span className={styles.hint}>No email or phone added</span>}</div></td><td data-label="Group">{h.group||<span className={styles.hint}>Not grouped</span>}</td><td data-label="Invited functions"><div className={styles.associations}>{h.functions.length?h.functions.map(f=><Link className={styles.association} key={f.id} href={`/weddings/${weddingId}/functions/${f.id}`}>{f.label}</Link>):<span className={styles.hint}>No functions selected</span>}</div></td><td data-label="Actions"><RecordActions href={`${base}/${h.id}`} name={h.displayName}/></td></tr>)}</tbody></table></div>:<section className={`${styles.card} ${styles.empty}`}><h2>{active.length?"No households match your filters.":"No households yet."}</h2><p>{active.length?"Try another search or clear your filters.":"Add a household and choose its invited functions."}</p>{active.length>0&&<Link className="text-link" href={base}>Clear filters</Link>}</section>}
  {result.nextCursor&&<div className={styles.pagination}><Link className="text-link" href={href({...query,cursor:result.nextCursor})}>More households →</Link></div>}
 </>;
}

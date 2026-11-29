import {ContinueFunctionDeletion} from "@/modules/functions/ui";
import Link from "next/link";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {listFunctions} from "@/modules/functions/service";
import {readWeddingContext} from "@/modules/weddings/read-service";
import styles from "@/modules/functions/functions.module.css";

export const metadata={title:"Functions"};
export default async function Functions({params,searchParams}:{params:Promise<{weddingId:string}>;searchParams:Promise<{status?:string;cursor?:string}>}){
 const {weddingId}=await params,q=await searchParams;
 const context=await planningRead(t=>readWeddingContext(t,weddingId));if(!context)return <AccountUnavailable/>;
 const result=await planningRead(t=>listFunctions(t,weddingId,q.status,q.cursor));if(!result)return <AccountUnavailable/>;
 const base=`/weddings/${weddingId}/functions`;
 const date=new Intl.DateTimeFormat("en-IN",{timeZone:context.wedding.timezone,dateStyle:"medium"});
 const time=new Intl.DateTimeFormat("en-IN",{timeZone:context.wedding.timezone,timeStyle:"short"});
 return <>
   <header className={styles.pageHeader}><div><p className="eyebrow">Your wedding</p><h1>Functions</h1><p>Plan each celebration, all in one place.</p></div><Link className="button" href={`${base}/new`}>+ Add function</Link></header>
   <nav className={styles.views} aria-label="Function filters">{[["","All functions"],["SCHEDULED","Scheduled"],["CANCELLED","Cancelled"]].map(([value,label])=><Link key={label} href={value?`${base}?status=${value}`:base} aria-current={(q.status||"")===value?"page":undefined}>{label}</Link>)}<span className={styles.hint}>Times in {context.wedding.timezone}</span></nav>
   {result.deleting.length>0&&<div className={styles.list} aria-label="Unfinished function deletions">{result.deleting.map(item=><ContinueFunctionDeletion key={item.id} weddingId={weddingId} id={item.id} name={item.name}/>)}</div>}
   {result.items.length?<div className={styles.tableWrap}><table className={styles.table} role="table"><caption>{result.items.length} {result.items.length===1?"function":"functions"} on this page{q.status?` · ${q.status==="CANCELLED"?"Cancelled":"Scheduled"}`:""}</caption><thead><tr><th scope="col">Function</th><th scope="col">Schedule</th><th scope="col">Venue</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>{result.items.map(item=>{
     const startDay=date.format(new Date(item.startsAt));
     return <tr key={item.id}>
       <th scope="row" className={styles.functionTitle}><Link href={`${base}/${item.id}`}>{item.name}</Link></th>
       <td data-label="Schedule"><time dateTime={item.startsAt}>{startDay}<span className={styles.scheduleTime}>{time.format(new Date(item.startsAt))}</span></time>{item.endsAt&&<span className={styles.endTime}>Until <time dateTime={item.endsAt}>{date.format(new Date(item.endsAt))} · {time.format(new Date(item.endsAt))}</time></span>}</td>
       <td data-label="Venue"><span className={!item.venue.name?styles.hint:undefined}>{item.venue.name||"Venue undecided"}</span></td>
       <td data-label="Status"><span className={`${styles.badge} ${item.status==="CANCELLED"?styles.cancelled:styles.scheduled}`}>{item.status==="CANCELLED"?"Cancelled":"Scheduled"}</span></td>
       <td data-label="Actions"><div className={styles.rowActions}><Link href={`${base}/${item.id}`}>View details</Link><Link href={`${base}/${item.id}/edit`} aria-label={`Edit ${item.name}`}>Edit</Link></div></td>
     </tr>;
   })}</tbody></table></div>:<section className={`${styles.card} ${styles.empty}`}><h2>{q.status?"No matching functions":"Your celebrations start here."}</h2><p>{q.status?"Try another filter.":"Add your first function, from Mehendi to the reception."}</p>{q.status&&<Link className="text-link" href={base}>View all functions</Link>}</section>}
   {result.nextCursor&&<div className={styles.pagination}><Link className="text-link" href={`${base}?${new URLSearchParams({...q,cursor:result.nextCursor})}`}>Next functions →</Link></div>}
 </>;
}

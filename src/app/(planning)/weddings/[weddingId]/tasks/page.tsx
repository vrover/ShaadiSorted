import Link from "next/link";
import {RecordActions} from "@/components/layout/record-actions";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {listTasks,taskOptions} from "@/modules/tasks/service";
import {taskListSchema,statusLabels,priorityLabels,type TaskQuery} from "@/modules/tasks/schemas";
import {TaskFilters} from "@/modules/tasks/ui";
import styles from "@/modules/tasks/tasks.module.css";

export const metadata={title:"Tasks"};
export default async function Tasks({params,searchParams}:{params:Promise<{weddingId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {weddingId}=await params,raw=await searchParams;
 const c=await planningRead(t=>readWeddingContext(t,weddingId));if(!c)return <AccountUnavailable/>;
 const parsed=taskListSchema.safeParse(raw);if(!parsed.success)return <><h1>Check your filters</h1><p>Choose valid filter values and a date range whose end follows its start.</p><Link href={`/weddings/${weddingId}/tasks`}>Clear filters</Link></>;
 const q=parsed.data,[result,members,functions]=await Promise.all([planningRead(t=>listTasks(t,weddingId,q)),planningRead(t=>taskOptions(t,weddingId,"members")),planningRead(t=>taskOptions(t,weddingId,"functions"))]);if(!result||!members||!functions)return <AccountUnavailable/>;
 const base=`/weddings/${weddingId}/tasks`;
 const href=(query:TaskQuery)=>`${base}?${new URLSearchParams(Object.fromEntries(Object.entries(query).filter(([,v])=>v!==undefined).map(([k,v])=>[k,String(v)])))}`;
 const date=new Intl.DateTimeFormat("en-IN",{timeZone:c.wedding.timezone,dateStyle:"medium",timeStyle:"short"});
 const active=Object.entries(q).filter(([key])=>key!=="cursor").map(([key,value])=>{
   let label:string;
   switch(key){
     case "status":label=statusLabels[q.status!];break;
     case "priority":label=`${priorityLabels[q.priority!]} priority`;break;
     case "assigneeId":label=value==="me"?"My tasks":value==="none"?"Unassigned":members.items.find(v=>v.id===value)?.label||"Selected teammate";break;
     case "functionId":label=value==="none"?"Wedding-wide":functions.items.find(v=>v.id===value)?.label||"Selected function";break;
     case "overdue":label=value==="true"?"Overdue only":"Not overdue";break;
     default:label=`${key==="dueFrom"?"From":"Through"} ${date.format(new Date(value))}`;
   }
   const next={...q};delete next.cursor;delete next[key as keyof TaskQuery];
   return {key,label,href:href(next)};
 });
 return <>
   <header className={styles.pageHeader}><div><p className="eyebrow">Your wedding</p><h1>Tasks</h1><p>Keep the little details moving.</p></div><Link className="button" href={`${base}/new`}>+ Add task</Link></header>
   <nav className={styles.views} aria-label="Task views"><Link href={base} aria-current={!active.length?"page":undefined}>All tasks</Link><Link href={href({...q,cursor:undefined,assigneeId:q.assigneeId==="me"?undefined:"me"})} aria-current={q.assigneeId==="me"?"page":undefined}>My tasks</Link><span className={styles.hint}>Times in {c.wedding.timezone}</span></nav>
   <TaskFilters key={JSON.stringify(q)} weddingId={weddingId} timezone={c.wedding.timezone} query={q} members={members} functions={functions}/>
   {active.length>0&&<div className={styles.activeFilters} aria-label="Applied filters"><span>Filtered by</span>{active.map(filter=><Link key={filter.key} href={filter.href} aria-label={`Remove filter: ${filter.label}`}>{filter.label} <span aria-hidden="true">×</span></Link>)}<Link className="text-link" href={base}>Clear all</Link></div>}
   {result.items.length?<div className={styles.tableWrap}><table className={styles.table} role="table"><caption className={styles.tableCaption}>{result.items.length} {result.items.length===1?"task":"tasks"} on this page{active.length?" · Filters applied":""}</caption><thead><tr><th scope="col">Task</th><th scope="col">Assignee</th><th scope="col">Priority</th><th scope="col">Due date</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>{result.items.map(item=><tr key={`${item.id}-${item.version}`} className={item.status==="COMPLETED"?styles.completed:undefined}>
     <th scope="row" className={styles.taskTitle}><Link href={`${base}/${item.id}`}>{item.title}</Link><span>{item.functionId&&item.functionName!=="Function unavailable"?<Link href={`/weddings/${weddingId}/functions/${item.functionId}`}>{item.functionName}</Link>:item.functionName||"Wedding-wide"}</span></th>
     <td data-label="Assignee"><span className={styles.assignee}>{item.assigneeName||"Unassigned"}</span>{item.assigneeInactive&&<span className={styles.removed}>Removed from team</span>}</td>
     <td data-label="Priority"><span className={`${styles.badge} ${styles[item.priority]}`}>{priorityLabels[item.priority]}</span></td>
     <td data-label="Due date" className={item.overdue?styles.overdue:undefined}>{item.dueAt?<><time dateTime={item.dueAt}>{date.format(new Date(item.dueAt))}</time>{item.overdue&&<span className={styles.overdueLabel}>Overdue</span>}</>:<span className={styles.hint}>No deadline</span>}</td>
     <td data-label="Status"><span className={`${styles.badge} ${styles[item.status]}`}>{statusLabels[item.status]}</span></td>
     <td data-label="Actions"><RecordActions href={`${base}/${item.id}`} name={item.title}/></td>
   </tr>)}</tbody></table></div>:<section className={`${styles.card} ${styles.empty}`}><h2>{active.length?q.assigneeId==="me"?"You have no tasks matching these filters.":"No tasks match these filters.":"No tasks yet."}</h2><p>{active.length?"Try changing your filters to see more tasks.":"Add your first task and give the next detail a place."}</p>{active.length&&<Link className="text-link" href={base}>Clear filters</Link>}</section>}
   {result.nextCursor&&<div className={styles.pagination}><Link className="text-link" href={href({...q,cursor:result.nextCursor})}>More tasks →</Link></div>}
 </>;
}

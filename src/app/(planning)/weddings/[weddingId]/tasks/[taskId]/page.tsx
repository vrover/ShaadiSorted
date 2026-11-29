import Link from "next/link";
import {OverlayBackLink} from "@/components/forms/form-overlay";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {readWeddingContext} from "@/modules/weddings/read-service";
import {readTask} from "@/modules/tasks/service";
import {statusLabels,priorityLabels} from "@/modules/tasks/schemas";
import {TaskActions} from "@/modules/tasks/ui";
import styles from "@/modules/tasks/tasks.module.css";
export const metadata={title:"Task details"};
export default async function Details({params}:{params:Promise<{weddingId:string;taskId:string}>}){const {weddingId,taskId}=await params;const c=await planningRead(t=>readWeddingContext(t,weddingId));if(!c)return <AccountUnavailable/>;const item=await planningRead(t=>readTask(t,weddingId,taskId));if(!item)return <AccountUnavailable/>;return <><OverlayBackLink href={`/weddings/${weddingId}/tasks`}>← Tasks</OverlayBackLink><h1>{item.title}</h1><section className={styles.card}><p>{statusLabels[item.status]} · {priorityLabels[item.priority]} priority</p><p>{item.functionId&&item.functionName!=="Function unavailable"?<Link className="text-link" href={`/weddings/${weddingId}/functions/${item.functionId}`}>{item.functionName}</Link>:item.functionName||"Wedding-wide"}</p><p>Assignee: {item.assigneeName||"Unassigned"}{item.assigneeInactive?" · Removed from team":""}</p><p className={item.overdue?styles.overdue:undefined}>{item.dueAt?`${item.overdue?"Overdue · ":"Due "}${new Intl.DateTimeFormat("en-IN",{timeZone:c.wedding.timezone,dateStyle:"long",timeStyle:"short"}).format(new Date(item.dueAt))}`:"No deadline"}</p><p className={styles.hint}>Times in {c.wedding.timezone}</p><p style={{whiteSpace:"pre-wrap"}}>{item.description||"No description."}</p><Link className="button" href={`/weddings/${weddingId}/tasks/${taskId}/edit`}>Edit task</Link><TaskActions key={item.version} weddingId={weddingId} item={item}/></section></>;}

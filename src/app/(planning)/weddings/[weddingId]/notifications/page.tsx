import Link from "next/link";
import {planningRead,AccountUnavailable} from "@/modules/auth/planning-page";
import {notifications} from "@/modules/functions/service";
import {MarkNotificationRead} from "@/modules/functions/notification-ui";
import styles from "@/modules/functions/functions.module.css";
export const metadata={title:"Notifications"};
export default async function Notifications({params}:{params:Promise<{weddingId:string}>}){const {weddingId}=await params;const data=await planningRead(t=>notifications(t,weddingId));if(!data)return <AccountUnavailable/>;return <><h1>Notifications</h1><p role="status">{data.unreadCount} unread</p><p className={styles.hint}>Showing your latest 25 notifications.</p><div className={styles.list}>{data.items.map(n=><article key={n.id} className={styles.card}><p>{n.read?"Read":"Unread"}</p><h2>{n.title}</h2><p>{n.message}</p><Link className="text-link" href={`/weddings/${weddingId}/${n.targetType==="TASK"?"tasks":"functions"}/${n.targetId}`}>Open {n.targetType==="TASK"?"task":"function"} →</Link>{!n.read&&<MarkNotificationRead weddingId={weddingId} id={n.id}/>}</article>)}{!data.items.length&&<p>You’re all caught up. Task assignments, deadlines and function changes will appear here.</p>}</div></>;}

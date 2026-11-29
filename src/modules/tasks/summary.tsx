import Link from "next/link";
import type {TaskDTO} from "./schemas";
import styles from "./tasks.module.css";
export function TaskSummary({weddingId,data}:{weddingId:string;data:{total:number;completed:number;overdue:number;items:TaskDTO[]}|null}){
 const base=`/weddings/${weddingId}/tasks`;
 return <section className={styles.card}><h2>Task progress</h2>{data?<><div className={styles.summary}><span>{data.completed} of {data.total} completed</span><Link href={`${base}?overdue=true`}>{data.overdue} overdue</Link></div><progress aria-label="Completed tasks" value={data.completed} max={Math.max(data.total,1)}/><h3>My tasks</h3>{data.items.length?<ul>{data.items.map(t=><li key={t.id}><Link href={`${base}/${t.id}`}>{t.title}</Link>{t.overdue?" · Overdue":""}</li>)}</ul>:<p>You have no incomplete tasks assigned to you.</p>}</>:<p>Tasks are temporarily unavailable. Refresh to try again.</p>}<Link className="text-link" href={base}>View all tasks →</Link> <Link className="text-link" href={`${base}/new`}>Add task →</Link></section>;
}

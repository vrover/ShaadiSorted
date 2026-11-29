import Link from "next/link";
import styles from "./record-actions.module.css";

export function RecordActions({href,name}:{href:string;name:string}){
 return <div className={styles.actions}>
   <Link href={href} aria-label={`View details: ${name}`}>View details</Link>
   <Link href={`${href}/edit`} aria-label={`Edit ${name}`}>Edit</Link>
 </div>;
}

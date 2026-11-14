import Link from "next/link";
import type { WeddingSummaryDTO } from "../schemas";
import { weddingTitle } from "../schemas";
import styles from "./onboarding.module.css";

export function WeddingIcon({ kind }: { kind: "arrow" | "calendar" | "location" | "heart" | "lock" | "plus" }) {
  const paths = {
    arrow: "M4 12h15m-6-6 6 6-6 6", calendar: "M7 3v4m10-4v4M4 10h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z",
    location: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    heart: "M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5Z", lock: "M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5ZM12 14v3", plus: "M12 5v14M5 12h14",
  };
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind]} /></svg>;
}

export function DraftNotice() {
  return <div className={styles.draftNotice}><WeddingIcon kind="lock" /><p>Your wedding starts as a draft. Guest access stays off. Creating it does not send invitations.</p></div>;
}

export function WeddingCard({ wedding }: { wedding: WeddingSummaryDTO }) {
  return <Link className={styles.weddingCard} href={`/weddings/${wedding.id}/dashboard`}>
    <div className={styles.cardTop}><span className={styles.badge}>{wedding.myRole === "ADMIN" ? "Admin" : "Organiser"}</span><span className={styles.lifecycle}>{wedding.status === "DRAFT" ? "Draft" : "Active"}</span></div>
    <h2>{weddingTitle(wedding.couple)}</h2>
    <p className={styles.meta}><WeddingIcon kind="location" />{wedding.city || "City undecided"}</p>
    <p className={styles.meta}><WeddingIcon kind="calendar" />{wedding.weddingDate ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${wedding.weddingDate}T00:00:00Z`)) : "Date undecided"}</p>
    <span className={styles.openWedding}>Open wedding <WeddingIcon kind="arrow" /></span>
  </Link>;
}

import Link from "next/link";
import type { WeddingDTO } from "../schemas";
import { weddingTitle } from "../schemas";
import styles from "./dashboard.module.css";

export function WeddingDashboard({ wedding }: { wedding: WeddingDTO }) {
  const base = `/weddings/${wedding.id}`;
  const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: wedding.timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => todayParts.find((value) => value.type === type)!.value;
  const today = `${part("year")}-${part("month")}-${part("day")}`;
  const days = wedding.weddingDate ? Math.round((Date.parse(`${wedding.weddingDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000) : null;
  const date = wedding.weddingDate ? new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${wedding.weddingDate}T00:00:00Z`)) : "Date undecided";
  const incomplete = !wedding.couple.partnerOneName || !wedding.couple.partnerTwoName || !wedding.city || !wedding.weddingDate;
  return <div className={styles.dashboard}>
    <div><p className="eyebrow">Your wedding · Dashboard</p><div className={styles.badges}><span>{wedding.status === "DRAFT" ? "Draft" : "Active"}</span><span>Guest access {wedding.guestAccessEnabled ? "on" : "off"}</span></div>
      <h1>{weddingTitle(wedding.couple)}</h1><p className={styles.subtitle}>{wedding.city || "City undecided"} · {date}</p>
      {days !== null && <p className={styles.countdown}>{days > 0 ? `${days} ${days === 1 ? "day" : "days"} to go` : days === 0 ? "Today is your wedding day" : "A celebration to remember"}</p>}
      <p className={styles.caption}>Dates shown in {wedding.timezone} · {wedding.myRole === "ADMIN" ? "Admin" : "Organiser"}</p>
    </div>
    {incomplete && <section className={styles.prompt}><div><h2>Make this space yours</h2><p>Add your wedding details whenever you’re ready.</p></div><Link className="text-link" href={`${base}/settings`}>Complete wedding details →</Link></section>}
    <div className={styles.grid}>
      <section className={styles.card}><p className="eyebrow">The celebration</p><h2>Wedding details</h2><dl><div><dt>Date</dt><dd>{date}</dd></div><div><dt>City</dt><dd>{wedding.city || "City undecided"}</dd></div></dl><Link className="text-link" href={`${base}/settings`}>Edit wedding details →</Link></section>
      <section className={styles.card}><p className="eyebrow">Your overall estimate</p><h2>Wedding budget</h2><p className={styles.amount}>{wedding.overallBudgetPaise === null ? "Not set" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(wedding.overallBudgetPaise / 100)}</p><p className={styles.caption}>One overall estimate for your celebration.</p><Link className="text-link" href={`${base}/settings`}>{wedding.overallBudgetPaise === null ? "Add an estimate" : "Edit estimate"} →</Link></section>
      <section className={styles.card}><p className="eyebrow">Plan together</p><h2>Your wedding team</h2><p>{wedding.myRole === "ADMIN" ? "Bring your people into the plan. View your team and invite someone to help." : "See the people sharing this wedding workspace with you."}</p><Link className="text-link" href={`${base}/team`}>View wedding team →</Link></section>
    </div>
    <section className={styles.future}><p className="eyebrow">Coming next</p><h2>Room for every detail</h2><p>Guest responses will join your dashboard as guest planning tools become available.</p></section>
  </div>;
}

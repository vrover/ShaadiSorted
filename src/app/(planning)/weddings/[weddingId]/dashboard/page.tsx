import {taskSummary} from "@/modules/tasks/service";
import {TaskSummary} from "@/modules/tasks/summary";
import type { Metadata } from "next";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingContext } from "@/modules/weddings/read-service";
import { WeddingDashboard } from "@/modules/weddings/ui/dashboard";
import { upcomingFunctions } from "@/modules/functions/service";
import Link from "next/link";

export const metadata: Metadata = { title: "Wedding dashboard" };
export const dynamic = "force-dynamic";

export default async function WeddingDashboardPage({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params;
  const context = await planningRead((token) => readWeddingContext(token, weddingId));
  if (!context) return <AccountUnavailable />;
  const [upcoming,tasks] = await Promise.all([planningRead(token => upcomingFunctions(token, weddingId)),planningRead(token=>taskSummary(token,weddingId))]);
  return <><WeddingDashboard wedding={context.wedding} /><TaskSummary weddingId={weddingId} data={tasks}/><section><h2>Upcoming functions</h2>{upcoming ? <><Link className="text-link" href={`/weddings/${weddingId}/notifications`}>Notifications · {upcoming.unreadCount} unread</Link>{upcoming.items.length ? upcoming.items.map(item => <article key={item.id}><h3><Link href={`/weddings/${weddingId}/functions/${item.id}`}>{item.name}</Link></h3><p>{new Intl.DateTimeFormat("en-IN", {timeZone:context.wedding.timezone,dateStyle:"medium",timeStyle:"short"}).format(new Date(item.startsAt))} · {item.venue.name || "Venue undecided"}</p></article>) : <p>No upcoming functions scheduled.</p>}</> : <p>Functions are temporarily unavailable. Refresh to try again.</p>}<Link className="text-link" href={`/weddings/${weddingId}/functions`}>View functions →</Link></section></>;
}

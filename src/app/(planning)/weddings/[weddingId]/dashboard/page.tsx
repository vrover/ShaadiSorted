import type { Metadata } from "next";
import Link from "next/link";

import { FoundationPanel } from "@/components/layout/foundation-panel";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingContext } from "@/modules/weddings/read-service";
import { weddingTitle } from "@/modules/weddings/schemas";

export const metadata: Metadata = { title: "Wedding dashboard" };

export const dynamic = "force-dynamic";

export default async function WeddingDashboardPage({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params;
  const context = await planningRead((token) => readWeddingContext(token, weddingId));
  if (!context) return <AccountUnavailable />;
  return (
    <>
      <p className="section-label"><Link href="/weddings">Your weddings</Link> / Dashboard</p>
      <FoundationPanel
        eyebrow="Wedding dashboard"
        showAvailabilityNotice={false}
        title={weddingTitle(context.wedding.couple)}
        description="Your shared space is ready. Complete your wedding details whenever you’re ready."
      />
      <p>{context.wedding.status === "DRAFT" ? "Draft · Guest access is off" : "Active wedding"} · {context.wedding.myRole === "ADMIN" ? "Admin" : "Organiser"}</p>
      <p>{context.wedding.city || "City undecided"} · {context.wedding.weddingDate || "Date undecided"}</p>
      <p>Wedding time zone: {context.wedding.timezone}</p>
      <Link className="button" href={`/weddings/${context.wedding.id}/settings`}>Edit wedding details</Link>
      {" "}<Link className="text-link" href={`/weddings/${context.wedding.id}/team`}>Wedding team</Link>
    </>
  );
}

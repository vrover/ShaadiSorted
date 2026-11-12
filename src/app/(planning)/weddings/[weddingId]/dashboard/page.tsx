import type { Metadata } from "next";
import Link from "next/link";

import { FoundationPanel } from "@/components/layout/foundation-panel";

export const metadata: Metadata = { title: "Wedding dashboard" };

export default function WeddingDashboardPage() {
  return (
    <>
      <p className="section-label"><Link href="/weddings">Your weddings</Link> / Dashboard</p>
      <FoundationPanel
        eyebrow="Wedding dashboard"
        title="The bigger picture, together."
        description="This dashboard is a shell. Saved wedding details, planning progress, and RSVP summaries will appear here as those features are implemented."
      />
    </>
  );
}

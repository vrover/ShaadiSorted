import type { Metadata } from "next";

import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingContext } from "@/modules/weddings/read-service";
import { WeddingSettingsForm } from "@/modules/weddings/ui/wedding-settings-form";

export const metadata: Metadata = { title: "Wedding details", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WeddingSettingsPage({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params;
  const context = await planningRead((token) => readWeddingContext(token, weddingId));
  if (!context) return <AccountUnavailable />;
  return <WeddingSettingsForm key={context.wedding.id} initialWedding={context.wedding} />;
}

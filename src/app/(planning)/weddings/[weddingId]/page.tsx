import { redirect } from "next/navigation";

import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingContext } from "@/modules/weddings/read-service";

export const dynamic = "force-dynamic";

export default async function SelectedWeddingPage({
  params,
}: {
  params: Promise<{ weddingId: string }>;
}) {
  const { weddingId } = await params;
  const context = await planningRead((token) => readWeddingContext(token, weddingId));
  if (!context) return <AccountUnavailable />;
  redirect(`/weddings/${encodeURIComponent(weddingId)}/dashboard`);
}

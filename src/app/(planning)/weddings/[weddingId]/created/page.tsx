import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingContext } from "@/modules/weddings/read-service";
import { weddingTitle } from "@/modules/weddings/schemas";
import { DraftNotice, WeddingIcon } from "@/modules/weddings/ui/wedding-ui";
import styles from "@/modules/weddings/ui/onboarding.module.css";

export const metadata: Metadata = { title: "Your wedding is ready", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WeddingCreatedPage({ params }: { params: Promise<{ weddingId: string }> }) {
  const { weddingId } = await params;
  const context = await planningRead((token) => readWeddingContext(token, weddingId));
  if (!context) return <AccountUnavailable />;
  if (context.wedding.status !== "DRAFT") redirect(`/weddings/${context.wedding.id}/dashboard`);
  return <section className={styles.confirmation} aria-labelledby="created-title">
    <span className={styles.symbol}><WeddingIcon kind="heart" /></span>
    <h1 id="created-title">Your shared space is ready.</h1>
    <p className={styles.couple}>{weddingTitle(context.wedding.couple)}</p><span className={styles.lifecycle}>Draft</span>
    <p className={styles.lead}>You can complete your wedding details anytime.</p>
    <DraftNotice />
    <div className={styles.formActions}><Link className="button" href={`/weddings/${context.wedding.id}/dashboard`}>Open your wedding <WeddingIcon kind="arrow" /></Link><Link className="text-link" href="/weddings">Your weddings</Link></div>
  </section>;
}

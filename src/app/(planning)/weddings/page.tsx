import type { Metadata } from "next";
import Link from "next/link";

import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingSelection } from "@/modules/weddings/read-service";
import { DraftNotice, WeddingCard, WeddingIcon } from "@/modules/weddings/ui/wedding-ui";

import styles from "@/modules/weddings/ui/onboarding.module.css";

export const metadata: Metadata = { title: "Your weddings" };

export const dynamic = "force-dynamic";

export default async function WeddingSelectorPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const { cursor } = await searchParams;
  const result = await planningRead((token) => readWeddingSelection(token, cursor));
  if (!result) return <AccountUnavailable />;
  return (
    <section aria-labelledby="weddings-title">
      {result.items.length ? <>
        <div className={styles.pageHeading}><div><p className="eyebrow">A space for every celebration</p><h1 id="weddings-title">Your weddings.</h1><p className={styles.lead}>Select a wedding to open its planning space.</p></div><Link className="button" href="/weddings/new"><WeddingIcon kind="plus" />Create another wedding</Link></div>
        <div className={styles.cards}>{result.items.map((wedding) => <WeddingCard key={wedding.id} wedding={wedding} />)}</div>
      </> : <div className={styles.empty}>
        <span className={styles.symbol}><WeddingIcon kind="heart" /></span><h1 id="weddings-title">Your weddings.</h1>
        <p className={styles.lead}>A calm, shared planning space for your family.<br />Start with what you know. The rest can come together as you go.</p>
        <Link className="button" href="/weddings/new">Create your wedding <WeddingIcon kind="arrow" /></Link><DraftNotice />
      </div>}
      {result.nextCursor && <Link className="text-link" href={`/weddings?cursor=${encodeURIComponent(result.nextCursor)}`}>Next weddings <span aria-hidden="true">→</span></Link>}
      <p className={styles.joining}>Each wedding has its own planning team. If you received an invitation, open the link from your email.</p>
    </section>
  );
}

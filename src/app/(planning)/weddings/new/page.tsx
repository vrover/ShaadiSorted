import type { Metadata } from "next";
import Link from "next/link";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { readWeddingCreationContext } from "@/modules/weddings/create-service";
import { CreateWeddingForm } from "@/modules/weddings/ui/create-wedding-form";
import styles from "@/modules/weddings/ui/onboarding.module.css";

export const metadata: Metadata = { title: "Create your wedding", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CreateWeddingPage() {
  const context = await planningRead(readWeddingCreationContext);
  if (!context) return <AccountUnavailable />;
  return <section className={styles.formPage} aria-labelledby="create-title">
    <Link className={`text-link ${styles.back}`} href="/weddings">← Back to your weddings</Link>
    <div className={styles.formCard}><p className="eyebrow">A thoughtful beginning</p><h1 id="create-title">A little beginning.<br /><em>A beautiful celebration.</em></h1><p className={styles.lead}>Start with what you know. You can add or change these details later.</p><CreateWeddingForm /></div>
  </section>;
}

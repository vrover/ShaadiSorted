import Link from "next/link";

import { BrandLogo, BrandMark } from "../../../components/layout/brand-logo";
import styles from "./auth.module.css";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}><Link href="/" aria-label="ShaadiSorted home"><BrandLogo /></Link><Link href="/" className={styles.backLink}>Back to the celebrations <span aria-hidden="true">↗</span></Link></header>
      <main id="main-content" className={styles.frame}>
        <aside className={styles.story} aria-label="A shared space for wedding planning">
          <BrandMark className={styles.storyMark} />
          <p className={styles.eyebrow}>A little space for everything ahead</p>
          <p className={styles.headline}>Every celebration.<br /><em>Beautifully sorted.</em></p>
          <p className={styles.storyDescription}>Your people. Your plans. A shared place to bring it all together.</p>
          <div className={styles.storyFoot}><span aria-hidden="true">◇</span> Made for Indian weddings. Built for togetherness.</div>
        </aside>
        <div className={styles.formPanel}>{children}</div>
      </main>
      <footer className={styles.footer}>A thoughtful beginning to your shared wedding plan.</footer>
    </div>
  );
}

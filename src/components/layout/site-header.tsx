import Link from "next/link";

import { BrandLogo } from "./brand-logo";
import styles from "./site-header.module.css";

const homeLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#for-your-guests", label: "For your guests" },
  { href: "#faqs", label: "FAQs" },
];

export function SiteHeader({
  area,
  homeNavigation = false,
}: {
  area: "Welcome" | "Account" | "Planning";
  homeNavigation?: boolean;
}) {
  if (homeNavigation) {
    return (
      <header className={styles.homeHeader}>
        <div className={styles.homeBar}>
          <Link className={styles.wordmark} href="/" aria-label="ShaadiSorted home">
            <BrandLogo />
          </Link>
          <nav className={styles.homeNavigation} aria-label="Main navigation">
            {homeLinks.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
          </nav>
          <div className={styles.homeActions}>
            <Link className={styles.signIn} href="/login">Sign in</Link>
            <Link className={styles.startButton} href="/login">Start planning</Link>
          </div>
          <details className={styles.mobileMenu}>
            <summary aria-label="Navigation menu"><span /><span /></summary>
            <nav aria-label="Mobile navigation">
              {homeLinks.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
              <Link href="/login">Sign in · Account preview</Link>
            </nav>
          </details>
        </div>
      </header>
    );
  }

  return (
    <header className={styles.header}>
      <Link className={styles.brand} href="/" aria-label="ShaadiSorted home">
        <BrandLogo />
      </Link>
      <nav className={styles.navigation} aria-label={`${area} navigation`}>
        <Link href="/weddings">
          Your weddings
        </Link>
        <span className={styles.badge}>Scaffold</span>
      </nav>
    </header>
  );
}

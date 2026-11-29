import Link from "next/link";
import { LogoutButton } from "../../modules/auth/ui/logout-button";

import { BrandLogo } from "./brand-logo";
import styles from "./site-header.module.css";
import { WeddingNavigation } from "./wedding-navigation";

const homeLinks = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#for-your-guests", label: "For your guests" },
  { href: "#faqs", label: "FAQs" },
];

export function SiteHeader({
  area,
  homeNavigation = false,
  signedInName,
  accountUnavailable = false,
}: {
  area: "Welcome" | "Account" | "Planning";
  homeNavigation?: boolean;
  signedInName?: string;
  accountUnavailable?: boolean;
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
            {signedInName ? <>
              <span className={styles.accountName} title={signedInName}>{signedInName}</span>
              <Link className={styles.startButton} href="/weddings">Your weddings</Link>
              <div className={styles.homeLogout}><LogoutButton /></div>
            </> : accountUnavailable ? <span role="status" className={styles.accountUnavailable}>Account access is temporarily unavailable</span> : <>
              <Link className={styles.signIn} href="/login">Sign in</Link>
              <Link className={styles.startButton} href="/register">Start planning</Link>
            </>}
          </div>
          <details className={styles.mobileMenu}>
            <summary aria-label="Navigation menu"><span /><span /></summary>
            <nav aria-label="Mobile navigation">
              {homeLinks.map((link) => <a key={link.href} href={link.href}>{link.label}</a>)}
              {signedInName ? <Link href="/weddings">Your weddings</Link> : !accountUnavailable && <Link href="/login">Sign in</Link>}
              {signedInName && <div className={styles.mobileAccount}><span>{signedInName}</span><LogoutButton /></div>}
            </nav>
          </details>
        </div>
      </header>
    );
  }

  return (
    <header className={styles.planningHeader}>
      <div className={styles.header}>
      <Link className={styles.brand} href="/" aria-label="ShaadiSorted home">
        <BrandLogo />
      </Link>
      <nav className={`${styles.navigation} ${signedInName ? styles.signedIn : ""}`} aria-label={`${area} navigation`}>
        <Link className={styles.weddingsLink} href="/weddings">
          Your weddings
        </Link>
        {signedInName ? <><span className={styles.accountName} title={signedInName}>{signedInName}</span><LogoutButton /></> : <span className={styles.badge}>In development</span>}
      </nav>
      </div>
      {area === "Planning" && signedInName && <WeddingNavigation />}
    </header>
  );
}

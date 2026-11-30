"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useRef } from "react";
import { BrandLogo } from "./brand-logo";
import { LogoutButton } from "../../modules/auth/ui/logout-button";
import styles from "./planning-shell.module.css";

function NavigationHint() {
  const { pending } = useLinkStatus();
  return <span className={styles.navigationHint} role={pending ? "status" : undefined}>
    {pending ? <><span className={styles.spinner} aria-hidden="true" /><span className={styles.srOnly}>Opening page…</span></> : <span aria-hidden="true">↗</span>}
  </span>;
}

export function PlanningShell({ name, children }: { name: string; children: React.ReactNode }) {
  const { weddingId } = useParams<{ weddingId?: string }>();
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const selected = Boolean(weddingId && /^[a-f0-9]{24}$/i.test(weddingId));
  const base = `/weddings/${weddingId}`;
  const links = [{ href: `${base}/dashboard`, label: "Dashboard" }, { href: `${base}/functions`, label: "Functions" }, { href: `${base}/tasks`, label: "Tasks" }, { href: `${base}/vendors`, label: "Vendors" }, { href: `${base}/households`, label: "Guests" }, { href: `${base}/gallery`, label: "Gallery" }, { href: `${base}/notifications`, label: "Notifications" }, { href: `${base}/settings`, label: "Wedding details" }, { href: `${base}/team`, label: "Wedding team" }];
  function navigation() {
    return <nav aria-label="Wedding navigation" className={styles.navigation}>
      <p className="eyebrow">Your workspace</p>
      {links.map((link) => <div key={link.href}>{link.label === "Wedding details" && <p className={styles.group}>Settings</p>}<Link href={link.href} aria-current={pathname === link.href || (["Functions","Tasks","Vendors","Guests","Gallery"].includes(link.label) && pathname.startsWith(`${link.href}/`)) ? "page" : undefined} onClick={() => drawer.current?.close()}>{link.label}<NavigationHint /></Link></div>)}
      <Link className={styles.switchLink} href="/weddings" onClick={() => drawer.current?.close()}>Switch wedding <NavigationHint /></Link>
    </nav>;
  }
  return <>
    <header className={styles.header}>
      <Link href="/" aria-label="ShaadiSorted home"><BrandLogo /></Link>
      <div className={styles.actions}>
        <Link href="/weddings" className={styles.selector}>{selected ? "Switch wedding" : "Your weddings"}</Link>
        <details className={styles.account} key={pathname}>
          <summary>Account <span aria-hidden="true">⌄</span></summary>
          <div className={styles.popover}><strong>{name}</strong><Link href="/weddings">Your weddings</Link><LogoutButton /></div>
        </details>
        {selected && <button className={styles.menu} onClick={() => drawer.current?.showModal()}>Menu</button>}
      </div>
    </header>
    <div className={selected ? styles.frame : styles.unselected}>
      {selected && <aside className={styles.sidebar}>{navigation()}<p className={styles.note}>Every celebration.<br />Beautifully sorted.</p></aside>}
      <main id="main-content" className={styles.main}>{children}</main>
    </div>
    {selected && <dialog ref={drawer} className={styles.drawer} onClick={(event) => { if (event.target === event.currentTarget) drawer.current?.close(); }} aria-label="Wedding menu">
      <div className={styles.drawerContent}><div className={styles.drawerHeading}><strong>Wedding workspace</strong><button onClick={() => drawer.current?.close()} aria-label="Close wedding menu">Close ×</button></div>{navigation()}</div>
    </dialog>}
  </>;
}

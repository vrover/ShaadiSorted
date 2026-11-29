"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import styles from "./site-header.module.css";

export function WeddingNavigation() {
  const params = useParams<{ weddingId?: string }>();
  const pathname = usePathname();
  const weddingId = params.weddingId;
  if (!weddingId || !/^[a-f0-9]{24}$/i.test(weddingId)) return null;
  const base = `/weddings/${weddingId}`;
  const links = [
    { href: `${base}/dashboard`, label: "Dashboard" },
    { href: `${base}/settings`, label: "Wedding details" },
    { href: `${base}/team`, label: "Wedding team" },
  ];
  return <nav className={styles.weddingNavigation} aria-label="Wedding navigation">
    {links.map(({ href, label }) => <Link key={href} href={href}
      aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}
  </nav>;
}

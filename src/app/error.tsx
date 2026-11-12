"use client";

import Link from "next/link";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main-content" className="workspace">
      <p className="eyebrow">Something went wrong</p>
      <h1>Let&apos;s try that again.</h1>
      <p>We couldn&apos;t display this page. Please retry or return to the home page.</p>
      <button className="button" type="button" onClick={reset}>Try again</button>
      <p><Link href="/">Back to ShaadiSorted</Link></p>
    </main>
  );
}

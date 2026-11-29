"use client";

export default function DashboardError({ retry }: { retry: () => void }) {
  return <section><p className="eyebrow">Please try again</p><h1>We couldn’t load your dashboard.</h1><p>Your wedding details couldn’t be loaded. Please retry.</p><button className="button" onClick={retry}>Retry</button></section>;
}

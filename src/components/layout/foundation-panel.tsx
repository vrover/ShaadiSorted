import Link from "next/link";

import styles from "./foundation-panel.module.css";

export function FoundationPanel({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <section className={styles.panel} aria-labelledby="page-title">
      <p className="eyebrow">{eyebrow}</p>
      <h1 id="page-title">{title}</h1>
      <p className={styles.description}>{description}</p>
      <div className={styles.notice}>
        <span className={styles.symbol} aria-hidden="true">✳</span>
        <div>
          <strong>The foundation is taking shape.</strong>
          <p>This is an early application shell. Accounts and saved wedding workspaces are not available yet.</p>
        </div>
      </div>
      {children}
      <Link className="text-link" href="/">Back to ShaadiSorted <span aria-hidden="true">↗</span></Link>
    </section>
  );
}

import Image from "next/image";

import styles from "./brand-logo.module.css";

/** The original Stitch emblem, with its own SVG viewBox for compact placement. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      className={className}
      src="/brand/shaadisorted-emblem.svg"
      width={32}
      height={48}
      alt=""
      unoptimized
    />
  );
}

/** Use within a home link; the adjacent wordmark names the decorative emblem. */
export function BrandLogo() {
  return (
    <span className={styles.lockup}>
      <BrandMark className={styles.emblem} />
      <span className={styles.wordmark}>Shaadi<span>Sorted</span></span>
    </span>
  );
}

import Image from "next/image";

import { HorizontalLogo } from "./horizontal-logo";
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

/** Shared Stitch horizontal logo, with a compact emblem at the narrowest widths. */
export function BrandLogo() {
  return (
    <span className={styles.lockup}>
      <HorizontalLogo className={styles.horizontal} />
      <span className={styles.compact}><BrandMark className={styles.emblem} /></span>
    </span>
  );
}

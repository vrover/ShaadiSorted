import type { ReactNode } from "react";
import { RoutedFormOverlay } from "@/components/forms/form-overlay";

// Presentation only: each intercepted page still authorises its own reads.
export default function Layout({ children }: { children: ReactNode }) {
  return <RoutedFormOverlay entity="gallery" wide>{children}</RoutedFormOverlay>;
}

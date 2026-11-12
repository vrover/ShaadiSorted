import type { Metadata } from "next";

import { FoundationPanel } from "@/components/layout/foundation-panel";

export const metadata: Metadata = { title: "Your weddings" };

export default function WeddingSelectorPage() {
  return (
    <FoundationPanel
      eyebrow="Wedding selector"
      title="A space for every celebration."
      description="Once account access is ready, this page will list only the weddings you belong to. Each wedding will have its own team and plans."
    />
  );
}

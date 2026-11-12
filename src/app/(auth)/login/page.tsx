import type { Metadata } from "next";

import { FoundationPanel } from "@/components/layout/foundation-panel";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <FoundationPanel
      eyebrow="Your account"
      title="Your plans start here."
      description="Sign-in will be available in the next milestone. Registration will be followed by a separate sign-in step."
    />
  );
}

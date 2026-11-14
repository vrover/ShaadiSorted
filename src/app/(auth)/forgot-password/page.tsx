import type { Metadata } from "next";
import { PasswordResetForm } from "@/modules/auth/ui/password-reset-form";
import { getIntegrationAvailability } from "@/lib/config/integration-availability";

export const metadata: Metadata = { title: "Reset your password", referrer: "no-referrer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return <PasswordResetForm mode="request" testRecipientOnly={getIntegrationAvailability().email.testRecipientOnly} />;
}

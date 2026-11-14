import type { Metadata } from "next";
import { PasswordResetForm } from "@/modules/auth/ui/password-reset-form";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function ResetPasswordPage() {
  return <PasswordResetForm mode="reset" />;
}

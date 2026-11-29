import type { Metadata } from "next";

import { AuthForm } from "@/modules/auth/ui/auth-form";
import { redirect } from "next/navigation";
import { readPageSession } from "@/modules/auth/page-session";
import { AccountUnavailable } from "@/modules/auth/planning-page";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await readPageSession();
  if (session.user) redirect("/weddings");
  if (session.unavailable) return <AccountUnavailable />;
  return <AuthForm mode="login" />;
}

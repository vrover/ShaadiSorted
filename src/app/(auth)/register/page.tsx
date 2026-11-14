import type { Metadata } from "next";

import { AuthForm } from "@/modules/auth/ui/auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default function RegisterPage() {
  return <AuthForm mode="register" />;
}

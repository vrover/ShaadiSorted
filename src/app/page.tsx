import type { Metadata } from "next";

import { HomePage } from "@/components/home/home-page";
import { readPageSession } from "@/modules/auth/page-session";

export const metadata: Metadata = {
  title: "ShaadiSorted — Every celebration. Beautifully sorted.",
  description: "A shared space for planning Indian weddings. Discover a calmer way to bring your functions, family, tasks, vendors, and guests together.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await readPageSession();
  return <HomePage signedInName={session.user?.displayName} accountUnavailable={session.unavailable} />;
}

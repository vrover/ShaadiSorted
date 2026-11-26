import type { Metadata } from "next";
import { cookies } from "next/headers";
import { inspectSession } from "@/modules/auth/service";
import { sessionCookieName } from "@/modules/auth/session-cookie";
import { AcceptInvitation } from "@/modules/weddings/ui/accept-invitation";
import { ApiError } from "@/lib/http/errors";

export const metadata: Metadata = { title: "Wedding team invitation", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TeamInvitationPage() {
  let signedIn = false;
  try {
    signedIn = Boolean(await inspectSession((await cookies()).get(sessionCookieName())?.value));
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 503)) throw error;
  }
  return <AcceptInvitation signedIn={signedIn} />;
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountUnavailable, planningRead } from "@/modules/auth/planning-page";
import { resendTransport } from "@/lib/email/resend";
import { ApiError } from "@/lib/http/errors";
import { teamService } from "@/modules/weddings/team-service";
import { TeamPanel } from "@/modules/weddings/ui/team-panel";

export const metadata: Metadata = { title: "Wedding team", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function WeddingTeamPage({ params, searchParams }: {
  params: Promise<{ weddingId: string }>;
  searchParams: Promise<{ members?: string | string[]; invitations?: string | string[] }>;
}) {
  const { weddingId } = await params;
  const query = await searchParams;
  const memberCursor = typeof query.members === "string" ? query.members : undefined;
  const inviteCursor = typeof query.invitations === "string" ? query.invitations : undefined;
  let context;
  try {
    context = await planningRead((token) => teamService.readPage(token, weddingId, { cursor: memberCursor }, { cursor: inviteCursor }));
  } catch (error) {
    if (error instanceof ApiError && error.code === "INVALID_CURSOR") redirect(`/weddings/${weddingId}/team`);
    throw error;
  }
  if (!context) return <AccountUnavailable />;
  let emailAvailable = false;
  if (context.wedding.myRole === "ADMIN") {
    try { resendTransport.preflight(); emailAvailable = true; }
    catch (error) { if (!(error instanceof ApiError && error.code === "EMAIL_NOT_CONFIGURED")) throw error; }
  }
  return <TeamPanel {...context} {...{ memberCursor, inviteCursor, emailAvailable }} />;
}

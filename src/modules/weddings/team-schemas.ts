import { z } from "zod";
import { emailSchema } from "../auth/schemas.ts";
import type { WeddingRole } from "./schemas.ts";

export const teamRoleSchema = z.enum(["ADMIN", "ORGANISER"]);
export const invitationStatusSchema = z.enum(["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"]);
export const inviteTeamSchema = z.strictObject({ email: emailSchema, role: teamRoleSchema });
export const replaceTeamInviteSchema = z.strictObject({ confirm: z.literal(true) });
export const acceptTeamInviteSchema = z.strictObject({ token: z.string().max(128) });
export const memberRemovalSchema = z.strictObject({ expectedVersion: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative()) });
export const teamListSchema = z.strictObject({
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(100)).optional(),
  cursor: z.string().max(100).optional(),
});
export const teamInviteListSchema = teamListSchema.extend({ status: invitationStatusSchema.optional() });

export type MemberDTO = {
  id: string; userId: string; displayName: string; email: string;
  role: WeddingRole; status: "ACTIVE" | "REVOKED"; joinedAt: string; version: number;
};
export type TeamDeliveryDTO = {
  id: string; status: "SENDING" | "SENT" | "FAILED" | "UNKNOWN"; lastAttemptAt: string;
};
export type TeamInvitationDTO = {
  id: string; email: string; role: WeddingRole; status: z.infer<typeof invitationStatusSchema>;
  expiresAt: string; acceptedAt: string | null; delivery: TeamDeliveryDTO | null;
};
export type TeamPage<T> = { items: T[]; nextCursor: string | null };

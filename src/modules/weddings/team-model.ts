import "server-only";

import mongoose, { Schema, type Model, type Types } from "mongoose";
import type { TeamInvitationDTO } from "./team-schemas.ts";
import type { WeddingRole } from "./schemas.ts";

export interface TeamInvitationRecord {
  _id: Types.ObjectId; weddingId: Types.ObjectId; email: string; emailNormalized: string;
  role: WeddingRole; tokenHash: string; invitedBy: Types.ObjectId; status: TeamInvitationDTO["status"];
  expiresAt: Date; acceptedAt: Date | null; acceptedBy: Types.ObjectId | null;
  acceptedMembershipVersion: number | null; schemaVersion: number;
}

const id = { type: Schema.Types.ObjectId, required: true, immutable: true };
const teamInviteSchema = new Schema<TeamInvitationRecord>({
  weddingId: id, invitedBy: id,
  email: { type: String, required: true, maxlength: 254, immutable: true },
  emailNormalized: { type: String, required: true, maxlength: 254, immutable: true },
  role: { type: String, enum: ["ADMIN", "ORGANISER"], required: true, immutable: true },
  tokenHash: { type: String, required: true, immutable: true, select: false },
  status: { type: String, enum: ["PENDING", "ACCEPTED", "REVOKED", "EXPIRED"], required: true },
  expiresAt: { type: Date, required: true, immutable: true },
  acceptedAt: { type: Date, default: null },
  acceptedBy: { type: Schema.Types.ObjectId, default: null },
  acceptedMembershipVersion: { type: Number, default: null },
  schemaVersion: { type: Number, default: 1 },
}, { collection: "teamInvitations", strict: "throw", timestamps: true, versionKey: false, autoCreate: false, autoIndex: false });

export const TeamInvitation: Model<TeamInvitationRecord> =
  (mongoose.models.ShaadiSortedTeamInvitation as Model<TeamInvitationRecord> | undefined) ??
  mongoose.model<TeamInvitationRecord>("ShaadiSortedTeamInvitation", teamInviteSchema);

import "server-only";

import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface AccountEmailRecord {
  _id: Types.ObjectId; scope: "ACCOUNT"; kind: "PASSWORD_RESET"; recipientUserId: Types.ObjectId;
  recipientEmail: string; payloadHash: string; idempotencyKey: string;
  status: "SENDING" | "SENT" | "FAILED" | "UNKNOWN";
  providerMessageId: string | null; attemptCount: number; firstAttemptAt: Date; lastAttemptAt: Date;
  acceptedAt: Date | null; providerDedupeUntil: Date; lastErrorCode: string | null;
  quotaReservation: { dayKey: string; monthKey: string; state: "RESERVED" | "COMMITTED" | "UNCERTAIN" | "RELEASED"; recipients: number };
  version: number; createdAt: Date; updatedAt: Date; schemaVersion: number;
}
export interface EmailUsageRecord {
  _id: string; provider: "RESEND"; metric: "EMAIL_DAY" | "EMAIL_MONTH";
  periodStart: Date; periodEnd: Date; limit: number; reserved: number; committed: number; uncertain: number;
  createdAt: Date; updatedAt: Date;
}
const options = { strict: "throw" as const, timestamps: true, versionKey: false as const, autoCreate: false, autoIndex: false };
const integer = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const deliveryFields = {
  recipientEmail: { type: String, required: true, maxlength: 254, immutable: true },
  payloadHash: { type: String, required: true, match: /^[a-f0-9]{64}$/, immutable: true },
  idempotencyKey: { type: String, required: true, maxlength: 256, immutable: true },
  status: { type: String, enum: ["SENDING", "SENT", "FAILED", "UNKNOWN"], required: true },
  providerMessageId: { type: String, default: null, maxlength: 256 }, attemptCount: integer,
  firstAttemptAt: { type: Date, required: true }, lastAttemptAt: { type: Date, required: true },
  acceptedAt: { type: Date, default: null }, providerDedupeUntil: { type: Date, required: true },
  lastErrorCode: { type: String, default: null, maxlength: 64 },
  quotaReservation: { type: new Schema({
    dayKey: { type: String, required: true }, monthKey: { type: String, required: true },
    state: { type: String, enum: ["RESERVED", "COMMITTED", "UNCERTAIN", "RELEASED"], required: true },
    recipients: { ...integer, min: 1 },
  }, { _id: false }), required: true },
  version: { ...integer, default: 0 }, schemaVersion: { ...integer, default: 1 },
};
const deliverySchema = new Schema<AccountEmailRecord>({
  ...deliveryFields,
  scope: { type: String, enum: ["ACCOUNT"], required: true, immutable: true },
  kind: { type: String, enum: ["PASSWORD_RESET"], required: true, immutable: true },
  recipientUserId: { type: Schema.Types.ObjectId, required: true, immutable: true },
}, { ...options, collection: "emailDeliveries" });

export type TeamEmailRecord = Omit<AccountEmailRecord, "scope" | "kind" | "recipientUserId"> & {
  scope: "TEAM"; kind: "TEAM_INVITATION"; weddingId: Types.ObjectId; teamInvitationId: Types.ObjectId;
};
const teamDeliverySchema = new Schema<TeamEmailRecord>({
  ...deliveryFields,
  scope: { type: String, enum: ["TEAM"], required: true, immutable: true },
  kind: { type: String, enum: ["TEAM_INVITATION"], required: true, immutable: true },
  weddingId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  teamInvitationId: { type: Schema.Types.ObjectId, required: true, immutable: true },
}, { ...options, collection: "emailDeliveries" });
const usageSchema = new Schema<EmailUsageRecord>({
  _id: { type: String, required: true }, provider: { type: String, enum: ["RESEND"], required: true },
  metric: { type: String, enum: ["EMAIL_DAY", "EMAIL_MONTH"], required: true },
  periodStart: { type: Date, required: true }, periodEnd: { type: Date, required: true },
  limit: integer, reserved: { ...integer, default: 0 }, committed: { ...integer, default: 0 }, uncertain: { ...integer, default: 0 },
}, { ...options, collection: "providerUsage" });

export const AccountEmail: Model<AccountEmailRecord> = (mongoose.models.ShaadiSortedAccountEmail as Model<AccountEmailRecord> | undefined) || mongoose.model<AccountEmailRecord>("ShaadiSortedAccountEmail", deliverySchema);
export const TeamEmail: Model<TeamEmailRecord> = (mongoose.models.ShaadiSortedTeamEmail as Model<TeamEmailRecord> | undefined) || mongoose.model<TeamEmailRecord>("ShaadiSortedTeamEmail", teamDeliverySchema);
export const EmailUsage: Model<EmailUsageRecord> = (mongoose.models.ShaadiSortedEmailUsage as Model<EmailUsageRecord> | undefined) || mongoose.model<EmailUsageRecord>("ShaadiSortedEmailUsage", usageSchema);

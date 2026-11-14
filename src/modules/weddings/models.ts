import "server-only";

import mongoose, { Schema, type Model, type Types } from "mongoose";

const options = { strict: "throw" as const, timestamps: true, versionKey: false as const, autoCreate: false, autoIndex: false };
const id = { type: Schema.Types.ObjectId, required: true, immutable: true };
const integer = { type: Number, min: 0, validate: Number.isSafeInteger, required: true };

export interface WeddingRecord {
  _id: Types.ObjectId; couple: { partnerOneName: string | null; partnerTwoName: string | null };
  city: string | null; weddingDate: string | null; timezone: string; introduction: string;
  themeKey: string; coverPhotoId: Types.ObjectId | null; status: "DRAFT" | "ACTIVE" | "DELETING";
  guestAccessEnabled: boolean; overallBudgetPaise: number | null; currency: "INR";
  createdBy: Types.ObjectId; creationRequestId: string; creationFingerprint: string; adminCount: number;
  invitationContentVersion: number; mediaUsage: { reservedBytes: number; storedBytes: number; limitBytes: number };
  deletion: null; version: number; schemaVersion: number; createdAt: Date; updatedAt: Date;
}
export interface MembershipRecord {
  _id: Types.ObjectId; weddingId: Types.ObjectId; userId: Types.ObjectId; role: "ADMIN" | "ORGANISER";
  status: "ACTIVE" | "REVOKED"; joinedAt: Date; revokedAt: Date | null; invitedBy: Types.ObjectId | null;
  version: number; schemaVersion: number; createdAt: Date; updatedAt: Date;
}
export interface CreationRecord {
  _id: Types.ObjectId; createdBy: Types.ObjectId; requestId: string; fingerprint: string;
  weddingId: Types.ObjectId; schemaVersion: number; createdAt: Date; updatedAt: Date;
}

const couple = new Schema({ partnerOneName: { type: String, maxlength: 120, default: null }, partnerTwoName: { type: String, maxlength: 120, default: null } }, { _id: false, strict: "throw" });
const usage = new Schema({ reservedBytes: integer, storedBytes: integer, limitBytes: integer }, { _id: false, strict: "throw" });
const weddingSchema = new Schema<WeddingRecord>({
  couple: { type: couple, required: true }, city: { type: String, maxlength: 120, default: null }, weddingDate: { type: String, default: null },
  timezone: { type: String, required: true }, introduction: { type: String, maxlength: 4000, default: "" },
  themeKey: { type: String, required: true }, coverPhotoId: { type: Schema.Types.ObjectId, default: null },
  status: { type: String, enum: ["DRAFT", "ACTIVE", "DELETING"], required: true }, guestAccessEnabled: { type: Boolean, required: true },
  overallBudgetPaise: { type: Number, min: 0, validate: (value: number | null) => value === null || Number.isSafeInteger(value), default: null },
  currency: { type: String, enum: ["INR"], required: true }, createdBy: id,
  creationRequestId: { type: String, required: true, immutable: true }, creationFingerprint: { type: String, required: true, immutable: true, select: false },
  adminCount: { ...integer, min: 1 }, invitationContentVersion: integer, mediaUsage: { type: usage, required: true },
  deletion: { type: String, default: null, enum: [null] }, version: integer, schemaVersion: { type: Number, required: true, default: 1 },
}, { ...options, collection: "weddings" });
const membershipSchema = new Schema<MembershipRecord>({
  weddingId: id, userId: id, role: { type: String, enum: ["ADMIN", "ORGANISER"], required: true },
  status: { type: String, enum: ["ACTIVE", "REVOKED"], required: true }, joinedAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null }, invitedBy: { type: Schema.Types.ObjectId, default: null },
  version: integer, schemaVersion: { type: Number, required: true, default: 1 },
}, { ...options, collection: "memberships" });
const creationSchema = new Schema<CreationRecord>({
  createdBy: id, weddingId: id, requestId: { type: String, required: true, immutable: true },
  fingerprint: { type: String, required: true, immutable: true, select: false }, schemaVersion: { type: Number, required: true, default: 1 },
}, { ...options, collection: "weddingCreations" });

export const Wedding: Model<WeddingRecord> = (mongoose.models.ShaadiSortedWedding as Model<WeddingRecord> | undefined) || mongoose.model<WeddingRecord>("ShaadiSortedWedding", weddingSchema);
export const Membership: Model<MembershipRecord> = (mongoose.models.ShaadiSortedMembership as Model<MembershipRecord> | undefined) || mongoose.model<MembershipRecord>("ShaadiSortedMembership", membershipSchema);
export const WeddingCreation: Model<CreationRecord> = (mongoose.models.ShaadiSortedWeddingCreation as Model<CreationRecord> | undefined) || mongoose.model<CreationRecord>("ShaadiSortedWeddingCreation", creationSchema);

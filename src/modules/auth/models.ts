import "server-only";

import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface UserRecord {
  _id: Types.ObjectId; email: string; emailNormalized: string; displayName: string;
  passwordHash: string; status: "ACTIVE" | "DISABLED"; authVersion: number;
  passwordChangedAt: Date; createdAt: Date; updatedAt: Date; schemaVersion: number;
}
export interface SessionRecord {
  _id: Types.ObjectId; userId: Types.ObjectId; tokenHash: string; userAuthVersion: number;
  expiresAt: Date; revokedAt: Date | null; createdAt: Date; updatedAt: Date; schemaVersion: number;
}
export interface PasswordResetRecord {
  _id: Types.ObjectId; userId: Types.ObjectId; tokenHash: string; userAuthVersion: number;
  status: "PENDING" | "CONSUMED" | "REVOKED"; expiresAt: Date; consumedAt: Date | null;
  createdAt: Date; updatedAt: Date; schemaVersion: number;
}
const options = { strict: "throw" as const, timestamps: true, versionKey: false as const, autoCreate: false, autoIndex: false };
const userSchema = new Schema<UserRecord>({
  email: { type: String, required: true, maxlength: 254 },
  emailNormalized: { type: String, required: true, maxlength: 254, immutable: true },
  displayName: { type: String, required: true, maxlength: 120 },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ["ACTIVE", "DISABLED"], default: "ACTIVE", required: true },
  authVersion: { type: Number, default: 0, required: true, min: 0, validate: Number.isSafeInteger },
  passwordChangedAt: { type: Date, required: true },
  schemaVersion: { type: Number, default: 1, required: true },
}, { ...options, collection: "users" });
const sessionSchema = new Schema<SessionRecord>({
  userId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  tokenHash: { type: String, required: true, match: /^[a-f0-9]{64}$/, select: false, immutable: true },
  userAuthVersion: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  expiresAt: { type: Date, required: true }, revokedAt: { type: Date, default: null },
  schemaVersion: { type: Number, default: 1, required: true },
}, { ...options, collection: "sessions" });
const passwordResetSchema = new Schema<PasswordResetRecord>({
  userId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  tokenHash: { type: String, required: true, match: /^[a-f0-9]{64}$/, select: false, immutable: true },
  userAuthVersion: { type: Number, required: true, min: 0, immutable: true, validate: Number.isSafeInteger },
  status: { type: String, enum: ["PENDING", "CONSUMED", "REVOKED"], default: "PENDING", required: true },
  expiresAt: { type: Date, required: true }, consumedAt: { type: Date, default: null },
  schemaVersion: { type: Number, default: 1, required: true },
}, { ...options, collection: "passwordResets" });

export const User: Model<UserRecord> = (mongoose.models.ShaadiSortedUser as Model<UserRecord> | undefined) || mongoose.model<UserRecord>("ShaadiSortedUser", userSchema);
export const Session: Model<SessionRecord> = (mongoose.models.ShaadiSortedSession as Model<SessionRecord> | undefined) || mongoose.model<SessionRecord>("ShaadiSortedSession", sessionSchema);
export const PasswordReset: Model<PasswordResetRecord> = (mongoose.models.ShaadiSortedPasswordReset as Model<PasswordResetRecord> | undefined) || mongoose.model<PasswordResetRecord>("ShaadiSortedPasswordReset", passwordResetSchema);

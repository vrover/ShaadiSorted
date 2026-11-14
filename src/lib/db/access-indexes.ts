import "server-only";

import type { mongo } from "mongoose";

export const accessIndexPlan: {
  collection: string;
  indexes: { name: string; key: Record<string, 1 | -1>; unique?: boolean; expireAfterSeconds?: number; partialFilterExpression?: Record<string, string | boolean> }[];
}[] = [
  { collection: "users", indexes: [{ name: "users_email_unique", key: { emailNormalized: 1 }, unique: true }] },
  { collection: "sessions", indexes: [
    { name: "sessions_token_unique", key: { tokenHash: 1 }, unique: true },
    { name: "sessions_user", key: { userId: 1 } },
    { name: "sessions_expiry", key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ] },
  { collection: "passwordResets", indexes: [
    { name: "password_resets_token_unique", key: { tokenHash: 1 }, unique: true },
    { name: "password_resets_pending_user_unique", key: { userId: 1 }, unique: true, partialFilterExpression: { status: "PENDING" } },
    { name: "password_resets_user_status", key: { userId: 1, status: 1 } },
    { name: "password_resets_expiry", key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ] },
  { collection: "emailDeliveries", indexes: [
    { name: "email_deliveries_idempotency_unique", key: { idempotencyKey: 1 }, unique: true },
    { name: "email_deliveries_reconciliation", key: { status: 1, providerDedupeUntil: 1 } },
  ] },
  { collection: "providerUsage", indexes: [] },
  { collection: "rateLimits", indexes: [{ name: "rate_limits_expiry", key: { expiresAt: 1 }, expireAfterSeconds: 0 }] },
  { collection: "memberships", indexes: [
    { name: "memberships_wedding_user_unique", key: { weddingId: 1, userId: 1 }, unique: true },
    { name: "memberships_user_status", key: { userId: 1, status: 1, weddingId: 1 } },
  ] },
  { collection: "weddings", indexes: [{ name: "weddings_creator_request_unique", key: { createdBy: 1, creationRequestId: 1 }, unique: true }] },
  { collection: "weddingCreations", indexes: [{ name: "wedding_creations_creator_request_unique", key: { createdBy: 1, requestId: 1 }, unique: true }] },
  { collection: "albums", indexes: [
    { name: "albums_wedding_status", key: { weddingId: 1, status: 1 } },
    { name: "albums_active_default_unique", key: { weddingId: 1 }, unique: true, partialFilterExpression: { status: "ACTIVE", isDefault: true } },
  ] },
  { collection: "guestLinks", indexes: [
    { name: "guest_links_token_unique", key: { tokenHash: 1 }, unique: true },
    { name: "guest_links_active_gallery_unique", key: { weddingId: 1 }, unique: true, partialFilterExpression: { scope: "GALLERY", status: "ACTIVE" } },
  ] },
];

const verified = new WeakMap<mongo.Db, Promise<void>>();

/** Verification only. Runtime traffic must never create collections or indexes. */
export async function requireAccessIndexes(db: mongo.Db) {
  let pending = verified.get(db);
  if (!pending) {
    pending = (async () => {
      for (const plan of accessIndexPlan) {
        const indexes = await db.collection(plan.collection).indexes();
        if (plan.collection === "weddingCreations" && indexes.some((index) => index.expireAfterSeconds !== undefined)) throw new Error("Creation receipts must not expire");
        for (const expected of plan.indexes) {
          if (!indexes.some((actual) =>
            JSON.stringify(Object.entries(actual.key)) === JSON.stringify(Object.entries(expected.key)) &&
            JSON.stringify(actual.partialFilterExpression) === JSON.stringify(expected.partialFilterExpression) && !actual.sparse &&
            (!expected.unique || actual.unique === true) &&
            (expected.expireAfterSeconds === undefined || actual.expireAfterSeconds === expected.expireAfterSeconds)
          )) throw new Error("Access database setup is incomplete");
        }
      }
    })();
    verified.set(db, pending);
  }
  try { await pending; } catch (error) { verified.delete(db); throw error; }
}

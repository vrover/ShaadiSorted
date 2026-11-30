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

export const teamIndexPlan: typeof accessIndexPlan = [
  { collection: "teamInvitations", indexes: [
    { name: "team_invitations_token_unique", key: { tokenHash: 1 }, unique: true },
    { name: "team_invitations_pending_email_unique", key: { weddingId: 1, emailNormalized: 1 }, unique: true, partialFilterExpression: { status: "PENDING" } },
    { name: "team_invitations_wedding_page", key: { weddingId: 1, _id: 1 } },
  ] },
  { collection: "emailDeliveries", indexes: [
    { name: "team_email_invitation_unique", key: { weddingId: 1, teamInvitationId: 1 }, unique: true, partialFilterExpression: { scope: "TEAM" } },
  ] },
];
// Setup includes team indexes. Existing account and wedding routes only require their own baseline.
const baselineIndexes = accessIndexPlan.slice();
accessIndexPlan.push(...teamIndexPlan);
const verified = new WeakMap<mongo.Db, Promise<void>>();
const verifiedTeam = new WeakMap<mongo.Db, Promise<void>>();

/** Verification only. Runtime traffic must never create collections or indexes. */
export async function requireAccessIndexes(db: mongo.Db, team = false) {
  const cache = team ? verifiedTeam : verified;
  let pending = cache.get(db);
  if (!pending) {
    pending = (async () => {
      for (const plan of team ? teamIndexPlan : baselineIndexes) {
        const indexes = await db.collection(plan.collection).indexes();
        if (["weddingCreations", "teamInvitations"].includes(plan.collection) && indexes.some((index) => index.expireAfterSeconds !== undefined)) throw new Error("Operational records must not expire");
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
    cache.set(db, pending);
  }
  try { await pending; } catch (error) { cache.delete(db); throw error; }
}

export const functionsIndexPlan: typeof accessIndexPlan = [
  {collection:"functions",indexes:[{name:"functions_schedule",key:{weddingId:1,status:1,startsAt:1,_id:1}}]},
  {collection:"functionCreations",indexes:[{name:"function_creations_request_unique",key:{weddingId:1,createdBy:1,requestId:1},unique:true}]},
  {collection:"notifications",indexes:[{name:"notifications_recipient_page",key:{weddingId:1,recipientUserId:1,createdAt:-1,_id:-1}},{name:"notifications_dedupe_unique",key:{weddingId:1,recipientUserId:1,deduplicationKey:1},unique:true}]},
];
accessIndexPlan.push(...functionsIndexPlan);

export const tasksIndexPlan: typeof accessIndexPlan = [
  {collection:"tasks",indexes:[
    {name:"tasks_wedding_page",key:{weddingId:1,_id:1}},
    {name:"tasks_assignee_due",key:{weddingId:1,assigneeId:1,status:1,dueAt:1,_id:1}},
    {name:"tasks_function",key:{weddingId:1,functionId:1}},
  ]},
  {collection:"taskCreations",indexes:[{name:"task_creations_request_unique",key:{weddingId:1,createdBy:1,requestId:1},unique:true}]},
];
accessIndexPlan.push(...tasksIndexPlan);

export const vendorsIndexPlan: typeof accessIndexPlan = [
 {collection:"vendors",indexes:[
  {name:"vendors_wedding_page",key:{weddingId:1,_id:1}},
  {name:"vendors_category_status",key:{weddingId:1,category:1,status:1,_id:1}},
  {name:"vendors_functions",key:{weddingId:1,functionIds:1,_id:1}},
 ]},
 {collection:"vendorCreations",indexes:[{name:"vendor_creations_request_unique",key:{weddingId:1,createdBy:1,requestId:1},unique:true}]},
];
accessIndexPlan.push(...vendorsIndexPlan);

export const householdsIndexPlan: typeof accessIndexPlan = [
 {collection:"households",indexes:[{name:"households_wedding_page",key:{weddingId:1,status:1,_id:1}},{name:"households_group_page",key:{weddingId:1,status:1,group:1,_id:1}}]},
 {collection:"householdFunctions",indexes:[{name:"household_function_unique",key:{weddingId:1,householdId:1,functionId:1},unique:true},{name:"household_invited",key:{weddingId:1,householdId:1,invited:1}},{name:"function_households",key:{weddingId:1,functionId:1,invited:1,householdId:1}}]},
 {collection:"householdCreations",indexes:[{name:"household_creations_request_unique",key:{weddingId:1,createdBy:1,requestId:1},unique:true}]},
 {collection:"guestLinks",indexes:[{name:"guest_links_active_household_unique",key:{weddingId:1,householdId:1},unique:true,partialFilterExpression:{scope:"HOUSEHOLD",status:"ACTIVE"}}]},
];
accessIndexPlan.push(...householdsIndexPlan);

export const galleryIndexPlan: typeof accessIndexPlan = [
 {collection:"albums",indexes:[{name:"albums_wedding_page",key:{weddingId:1,status:1,_id:1}}]},
 {collection:"albumCreations",indexes:[{name:"album_creations_request_unique",key:{weddingId:1,createdBy:1,requestId:1},unique:true}]},
 {collection:"photos",indexes:[
  {name:"photos_upload_unique",key:{weddingId:1,uploadId:1},unique:true},
  {name:"photos_gallery_page",key:{weddingId:1,status:1,_id:-1}},
  {name:"photos_album_page",key:{weddingId:1,albumId:1,status:1,_id:-1}},
 ]},
];
accessIndexPlan.push(...galleryIndexPlan);

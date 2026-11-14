import "server-only";

import { createHash } from "node:crypto";
import mongoose, { Types } from "mongoose";
import { getServerConfig } from "../../lib/config/server.ts";
import { accessDatabase, databaseOperation } from "../../lib/db/access.ts";
import { ApiError } from "../../lib/http/errors.ts";
import { newGalleryToken } from "../../lib/security/guest-token.ts";
import { inspectSession } from "../auth/service.ts";
import { Membership, Wedding, WeddingCreation } from "./models.ts";
import { canonicalWeddingInput, createWeddingSchema, creationKeySchema, type CreateWeddingInput } from "./schemas.ts";
import { projectWeddingDetail } from "./projections.ts";

export async function readWeddingCreationContext(token?: string) {
  const session = await inspectSession(token);
  if (!session) throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Please sign in to continue.");
  return { user: session.user };
}

/** Every retry is scoped to the current account; receipts survive wedding removal. */
export async function createWedding(token: string | undefined, requestKey: string, input: CreateWeddingInput) {
  const { user } = await readWeddingCreationContext(token);
  const requestId = creationKeySchema.parse(requestKey);
  const data = canonicalWeddingInput(createWeddingSchema.parse(input));
  const fingerprint = createHash("sha256").update(JSON.stringify(data)).digest("hex");
  const createdBy = new Types.ObjectId(user.id);
  const db = await accessDatabase();

  return databaseOperation(async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await mongoose.connection.transaction(async (session) => {
          const previous = await WeddingCreation.findOne({ createdBy, requestId }).select("+fingerprint").session(session).lean();
          if (previous) {
            if (previous.fingerprint !== fingerprint) throw new ApiError(409, "IDEMPOTENCY_KEY_REUSED", "This request ID was already used with different wedding details. Check Your weddings before starting a new request.");
            const wedding = await Wedding.findOne({ _id: previous.weddingId, status: { $in: ["DRAFT", "ACTIVE"] } }).session(session).lean();
            const membership = wedding && await Membership.findOne({ weddingId: previous.weddingId, userId: createdBy, status: "ACTIVE", role: { $in: ["ADMIN", "ORGANISER"] } }).session(session).lean();
            if (!wedding || !membership) throw new ApiError(404, "RESOURCE_NOT_FOUND", "This wedding is no longer available. The original creation request cannot create it again.");
            return { wedding: projectWeddingDetail(wedding, membership.role), replayed: true };
          }

          const weddingId = new Types.ObjectId(), linkId = new Types.ObjectId();
          const credential = newGalleryToken(weddingId.toString(), linkId.toString());
          const now = new Date();
          await WeddingCreation.create([{ createdBy, requestId, fingerprint, weddingId }], { session });
          const [wedding] = await Wedding.create([{
            _id: weddingId, ...data, coverPhotoId: null, status: "DRAFT", guestAccessEnabled: false, currency: "INR",
            createdBy, creationRequestId: requestId, creationFingerprint: fingerprint, adminCount: 1,
            invitationContentVersion: 0, mediaUsage: { reservedBytes: 0, storedBytes: 0, limitBytes: getServerConfig().WEDDING_MEDIA_LIMIT_BYTES },
            deletion: null, version: 0,
          }], { session });
          await Membership.create([{ weddingId, userId: createdBy, role: "ADMIN", status: "ACTIVE", joinedAt: now, revokedAt: null, invitedBy: null, version: 0 }], { session });
          // Only creation bootstrap is implemented; gallery access/storage stay unavailable.
          await db.collection("albums").insertOne({ weddingId, title: "General", functionId: null, isDefault: true, status: "ACTIVE", createdBy, version: 0, schemaVersion: 1, createdAt: now, updatedAt: now }, { session });
          await db.collection("guestLinks").insertOne({ _id: linkId, weddingId, scope: "GALLERY", ...credential, status: "ACTIVE", generation: 1, replacesLinkId: null, revokedAt: null, createdBy, schemaVersion: 1, createdAt: now, updatedAt: now }, { session });
          return { wedding: projectWeddingDetail(wedding.toObject(), "ADMIN"), replayed: false };
        }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, maxCommitTimeMS: 5000 });
      } catch (error) {
        // Competing initial requests may collide at the permanent creator/key index.
        if (attempt >= 2 || !error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
      }
    }
  });
}

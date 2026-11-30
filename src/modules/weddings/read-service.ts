import "server-only";
import { cache } from "react";

import { createHmac, timingSafeEqual } from "node:crypto";
import { Types } from "mongoose";

import { getServerConfig } from "../../lib/config/server.ts";
import { accessDatabase, databaseOperation, unavailable } from "../../lib/db/access.ts";
import { ApiError } from "../../lib/http/errors.ts";
import type { UserDTO } from "../auth/schemas.ts";
import type { WeddingRecord } from "./models.ts";
import { projectWeddingDetail, projectWeddingSummary } from "./projections.ts";
import type { WeddingDTO, WeddingRole } from "./schemas.ts";

type Role = WeddingRole;
type Membership = { _id: Types.ObjectId; weddingId: Types.ObjectId; userId: Types.ObjectId; role: Role; status: string };
export type { WeddingSummaryDTO as WeddingSelectionItem } from "./schemas.ts";

function cursorSignature(value: string, userId: string) {
  const secret = getServerConfig().RATE_LIMIT_IP_SECRET;
  if (!secret) throw unavailable();
  return createHmac("sha256", secret).update(`selector:v1:${userId}:${value}`).digest("base64url");
}

function decodeCursor(cursor: string | undefined, userId: string) {
  if (!cursor) return null;
  if (typeof cursor !== "string" || cursor.length > 100) throw new ApiError(400, "INVALID_CURSOR", "Reopen your wedding list to continue.");
  const [id, signature, extra] = cursor.split(".");
  const expected = cursorSignature(id, userId);
  if (extra || !/^[a-f0-9]{24}$/.test(id) || !signature || !/^[A-Za-z0-9_-]{43}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    throw new ApiError(400, "INVALID_CURSOR", "Reopen your wedding list to continue.");
  }
  return new Types.ObjectId(id);
}

/** A session supplies identity only. Each result is restricted to active memberships. */
export async function readWeddingSelection(token: string | undefined, cursor?: string) {
  const { inspectSession } = await import("../auth/service.ts");
  const session = await inspectSession(token);
  if (!session) throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Please sign in to continue.");
  const after = decodeCursor(cursor, session.user.id);
  const db = await accessDatabase();
  return databaseOperation(async () => {
    const memberships = await db.collection<Membership>("memberships").find({ userId: new Types.ObjectId(session.user.id), status: "ACTIVE", role: { $in: ["ADMIN", "ORGANISER"] }, ...(after ? { _id: { $gt: after } } : {}) }).sort({ _id: 1 }).limit(26).toArray();
    const page = memberships.slice(0, 25);
    const weddings = await db.collection<WeddingRecord>("weddings").find({ _id: { $in: page.map((membership) => membership.weddingId) }, status: { $in: ["DRAFT", "ACTIVE"] } }, { projection: { couple: 1, city: 1, weddingDate: 1, themeKey: 1, status: 1 } }).toArray();
    const items = [];
    for (const membership of page) {
      const wedding = weddings.find((item) => item._id.equals(membership.weddingId));
      if (wedding) items.push(projectWeddingSummary(wedding, membership.role));
    }
    const last = page.at(-1)?._id.toString();
    return { user: session.user, items, nextCursor: memberships.length > 25 && last ? `${last}.${cursorSignature(last, session.user.id)}` : null };
  });
}

export const readWeddingContext = cache(async function readWeddingContext(token: string | undefined, weddingId: string): Promise<{ user: UserDTO; wedding: WeddingDTO }> {
  const { inspectSession } = await import("../auth/service.ts");
  const session = await inspectSession(token);
  if (!session) throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Please sign in to continue.");
  if (!/^[a-f0-9]{24}$/i.test(weddingId)) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Wedding not found.");
  const db = await accessDatabase();
  return databaseOperation(async () => {
    const id = new Types.ObjectId(weddingId);
    const membership = await db.collection<Membership>("memberships").findOne({ weddingId: id, userId: new Types.ObjectId(session.user.id), status: "ACTIVE", role: { $in: ["ADMIN", "ORGANISER"] } });
    const wedding = membership && await db.collection<WeddingRecord>("weddings").findOne({ _id: id, status: { $in: ["DRAFT", "ACTIVE"] } }, { projection: { couple: 1, city: 1, weddingDate: 1, themeKey: 1, status: 1, timezone: 1, introduction: 1, coverPhotoId: 1, guestAccessEnabled: 1, overallBudgetPaise: 1, currency: 1, version: 1, createdAt: 1, updatedAt: 1 } });
    if (!membership || !wedding) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Wedding not found.");
    return { user: session.user, wedding: projectWeddingDetail(wedding, membership.role) };
  });
});

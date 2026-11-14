import "server-only";

import { createHmac } from "node:crypto";

import { getServerConfig } from "../config/server.ts";
import { accessDatabase, databaseOperation, unavailable } from "../db/access.ts";
import { clientIp } from "../security/client-ip.ts";

export async function consumeApiLimit(request: Request, now = Date.now()) {
  const config = getServerConfig();
  if (!config.RATE_LIMIT_IP_SECRET) throw unavailable();
  const ip = clientIp(request);
  const windowMs = config.RATE_LIMIT_WINDOW_SECONDS * 1000;
  const start = Math.floor(now / windowMs) * windowMs;
  const reset = start + windowMs;
  const digest = createHmac("sha256", config.RATE_LIMIT_IP_SECRET).update(ip).digest("hex");
  const id = `${process.env.VERCEL_ENV || "local"}:${digest}:${start}`;
  const db = await accessDatabase();
  return databaseOperation(async () => {
    const collection = db.collection<{ _id: string; count: number; windowStart: Date; expiresAt: Date; createdAt: Date; updatedAt: Date }>("rateLimits");
    const update = {
      $inc: { count: 1 }, $set: { updatedAt: new Date(now) },
      $setOnInsert: { windowStart: new Date(start), expiresAt: new Date(reset + 600_000), createdAt: new Date(now) },
    };
    let record;
    try { record = await collection.findOneAndUpdate({ _id: id }, update, { upsert: true, returnDocument: "after" }); }
    catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
      record = await collection.findOneAndUpdate({ _id: id }, update, { returnDocument: "after" });
    }
    if (!record) throw new Error("Counter unavailable");
    return {
      allowed: record.count <= config.RATE_LIMIT_MAX,
      retryAfter: Math.max(1, Math.ceil((reset - now) / 1000)),
      headers: {
        "X-RateLimit-Limit": String(config.RATE_LIMIT_MAX),
        "X-RateLimit-Remaining": String(Math.max(0, config.RATE_LIMIT_MAX - record.count)),
        "X-RateLimit-Reset": String(Math.ceil(reset / 1000)),
      },
    };
  });
}

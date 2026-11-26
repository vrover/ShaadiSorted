import "server-only";

import mongoose, { type ClientSession, type Types } from "mongoose";
import { ApiError } from "../http/errors.ts";
import { AccountEmail, EmailUsage, TeamEmail } from "./models.ts";
import type { EmailSettings, SendOutcome } from "./resend.ts";

export function emailPeriods(settings: EmailSettings, now: Date) {
  const year = now.getUTCFullYear(), month = now.getUTCMonth(), day = now.getUTCDate();
  return [
    { key: `resend:DAY:${now.toISOString().slice(0, 10)}`, metric: "EMAIL_DAY" as const, limit: settings.dailyLimit,
      start: new Date(Date.UTC(year, month, day)), end: new Date(Date.UTC(year, month, day + 1)) },
    { key: `resend:MONTH:${now.toISOString().slice(0, 7)}`, metric: "EMAIL_MONTH" as const, limit: settings.monthlyLimit,
      start: new Date(Date.UTC(year, month, 1)), end: new Date(Date.UTC(year, month + 1, 1)) },
  ];
}
export function emailQuotaExceeded() {
  return new ApiError(503, "EMAIL_QUOTA_EXCEEDED", "Password reset email is temporarily unavailable. Please try again later.", true);
}
/** Uniform preflight before looking up an account; this does not claim provider health. */
export async function checkEmailCapacity(settings: EmailSettings, now: Date) {
  for (const period of emailPeriods(settings, now)) {
    const usage = await EmailUsage.findById(period.key).lean();
    if (usage && usage.reserved + usage.committed + usage.uncertain >= period.limit) throw emailQuotaExceeded();
  }
}
export async function reserveEmailCapacity(settings: EmailSettings, now: Date, session: ClientSession) {
  const periods = emailPeriods(settings, now);
  for (const period of periods) {
    await EmailUsage.updateOne({ _id: period.key }, { $setOnInsert: {
      provider: "RESEND", metric: period.metric, periodStart: period.start, periodEnd: period.end,
      limit: period.limit, reserved: 0, committed: 0, uncertain: 0,
    } }, { session, upsert: true });
    const result = await EmailUsage.updateOne({ _id: period.key,
      $expr: { $lt: [{ $add: ["$reserved", "$committed", "$uncertain"] }, period.limit] },
    }, { $inc: { reserved: 1 }, $set: { limit: period.limit } }, { session });
    if (result.modifiedCount !== 1) throw emailQuotaExceeded();
  }
  return { dayKey: periods[0].key, monthKey: periods[1].key, state: "RESERVED" as const, recipients: 1 };
}
/** Conditional settlement makes retries safe; a crashed SENDING reservation stays held for reconciliation. */
export function settleAccountEmail(id: Types.ObjectId, outcome: SendOutcome, now: Date) {
  return settleEmail(id, outcome, now, { scope: "ACCOUNT" });
}

export async function settleEmail(id: Types.ObjectId, outcome: SendOutcome, now: Date, target: { scope: "ACCOUNT" } | { scope: "TEAM"; weddingId: Types.ObjectId }) {
  const filter = { _id: id, status: "SENDING" as const, "quotaReservation.state": "RESERVED" as const };
  await mongoose.connection.transaction(async (session) => {
    const delivery = target.scope === "TEAM"
      ? await TeamEmail.findOne({ ...filter, ...target }).session(session).lean()
      : await AccountEmail.findOne({ ...filter, scope: "ACCOUNT" }).session(session).lean();
    if (!delivery) return;
    const state = outcome.status === "SENT" ? "COMMITTED" : outcome.status === "UNKNOWN" ? "UNCERTAIN" : "RELEASED";
    for (const key of [delivery.quotaReservation.dayKey, delivery.quotaReservation.monthKey]) {
      const result = await EmailUsage.updateOne({ _id: key, reserved: { $gte: 1 } }, { $inc: {
        reserved: -1, ...(state === "COMMITTED" ? { committed: 1 } : state === "UNCERTAIN" ? { uncertain: 1 } : {}),
      } }, { session });
      if (result.modifiedCount !== 1) throw new Error("Email accounting needs reconciliation");
    }
    const update = {
      $set: { status: outcome.status, "quotaReservation.state": state,
        providerMessageId: outcome.status === "SENT" ? outcome.providerMessageId : null,
        acceptedAt: outcome.status === "SENT" ? now : null, lastErrorCode: outcome.status === "SENT" ? null : outcome.code },
      $inc: { version: 1 },
    };
    if (target.scope === "TEAM") await TeamEmail.updateOne({ ...filter, ...target }, update, { session });
    else await AccountEmail.updateOne({ ...filter, scope: "ACCOUNT" }, update, { session });
  });
}

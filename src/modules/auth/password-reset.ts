import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import mongoose, { Types, type ClientSession } from "mongoose";
import { accessDatabase, databaseOperation } from "../../lib/db/access.ts";
import { AccountEmail } from "../../lib/email/models.ts";
import { checkEmailCapacity, reserveEmailCapacity, settleAccountEmail } from "../../lib/email/quota.ts";
import { resendTransport, type EmailPayload, type ResetEmailTransport, type SendOutcome } from "../../lib/email/resend.ts";
import { ApiError } from "../../lib/http/errors.ts";
import { PasswordReset, User } from "./models.ts";
import { hashPassword } from "./password.ts";
import { forgotPasswordSchema, resetPasswordSchema, type ForgotPasswordInput, type ResetPasswordInput } from "./schemas.ts";
import { tokenHash } from "./service.ts";

const resetAcknowledgement = { message: "If an eligible account matches that address, you’ll receive a password reset link. Check your inbox and spam folder." };
const invalidLink = () => new ApiError(400, "RESET_LINK_INVALID", "This reset link is invalid or has expired. Please request a new one.");
const validResetToken = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token);

async function resetTransaction<T>(operation: (session: ClientSession) => Promise<T>): Promise<T> {
  // The pending-user unique index also protects simultaneous first issuances.
  for (let attempt = 0; ; attempt++) {
    try { return await mongoose.connection.transaction(operation); }
    catch (error) {
      if (attempt >= 2 || !error || typeof error !== "object" || !("code" in error) || error.code !== 11000) throw error;
    }
  }
}

/** Transport/clock injection is only for isolated tests; runtime uses the fixed Resend adapter. */
export function createPasswordResetService(transport: ResetEmailTransport, clock: () => Date = () => new Date()) {
  return {
    async request(input: ForgotPasswordInput) {
      const data = forgotPasswordSchema.parse(input);
      const settings = transport.preflight();
      await accessDatabase();
      await databaseOperation(() => checkEmailCapacity(settings, clock()));
      // Infrastructure/quota preflights above run before any account lookup.
      try {
        const user = await User.findOne({ emailNormalized: data.email.toLowerCase(), status: "ACTIVE" }).lean();
        if (!user || (settings.testRecipient && user.emailNormalized !== settings.testRecipient.toLowerCase())) return resetAcknowledgement;
        const token = randomBytes(32).toString("base64url");
        const resetId = new Types.ObjectId(), deliveryId = new Types.ObjectId();
        const now = clock(), expiresAt = new Date(now.getTime() + 30 * 60000);
        // Fragments are never sent to Next.js/access logs or Referer headers.
        const url = new URL("/reset-password", settings.origin);
        url.hash = `token=${token}`;
        const payload: EmailPayload = { from: settings.from, to: [user.email], subject: "Reset your ShaadiSorted password",
          text: `A password reset was requested for your ShaadiSorted account.\n\nChoose a new password using this link within 30 minutes:\n${url.href}\n\nOnly the newest link works. If you didn’t request this, you can ignore this email. Your password has not changed.` };
        const idempotencyKey = `password-reset/${randomUUID()}`;
        await resetTransaction(async (session) => {
          const current = await User.exists({ _id: user._id, status: "ACTIVE", authVersion: user.authVersion }).session(session);
          if (!current) throw invalidLink();
          await PasswordReset.updateMany({ userId: user._id, status: "PENDING" }, { $set: { status: "REVOKED" } }, { session });
          await PasswordReset.create([{ _id: resetId, userId: user._id, tokenHash: tokenHash(token), userAuthVersion: user.authVersion, expiresAt }], { session });
          const quotaReservation = await reserveEmailCapacity(settings, now, session);
          await AccountEmail.create([{ _id: deliveryId, scope: "ACCOUNT", kind: "PASSWORD_RESET", recipientUserId: user._id,
            recipientEmail: user.email, payloadHash: createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
            idempotencyKey, status: "SENDING", attemptCount: 1, firstAttemptAt: now, lastAttemptAt: now,
            providerDedupeUntil: new Date(now.getTime() + 86400000), quotaReservation }], { session });
        });
        let outcome: SendOutcome;
        try { outcome = await transport.send(payload, idempotencyKey); }
        catch { outcome = { status: "UNKNOWN", code: "EMAIL_OUTCOME_UNKNOWN" }; }
        // No external calls occur inside a database transaction. Never retry an unknown send.
        await settleAccountEmail(deliveryId, outcome, clock());
        if (outcome.status === "FAILED") {
          await PasswordReset.updateOne({ _id: resetId, status: "PENDING" }, { $set: { status: "REVOKED" } });
        }
      } catch {
        // Uniform public response even when a per-account send/settlement fails. No secrets in logs.
        console.warn("Password reset request did not complete; inspect account-email delivery state.");
      }
      return resetAcknowledgement;
    },
    async reset(input: ResetPasswordInput) {
      const data = resetPasswordSchema.parse(input);
      if (!validResetToken(data.token)) throw invalidLink();
      await accessDatabase();
      return databaseOperation(async () => {
        const match = { tokenHash: tokenHash(data.token), status: "PENDING" as const, expiresAt: { $gt: clock() } };
        const pending = await PasswordReset.findOne(match).lean();
        if (!pending || !await User.exists({ _id: pending.userId, status: "ACTIVE", authVersion: pending.userAuthVersion })) throw invalidLink();
        const passwordHash = await hashPassword(data.newPassword);
        await resetTransaction(async (session) => {
          const now = clock();
          const reset = await PasswordReset.findOneAndUpdate({ ...match, expiresAt: { $gt: now } },
            { $set: { status: "CONSUMED", consumedAt: now } }, { session, returnDocument: "after" }).lean();
          if (!reset) throw invalidLink();
          const updated = await User.updateOne({ _id: reset.userId, status: "ACTIVE", authVersion: reset.userAuthVersion },
            { $set: { passwordHash, passwordChangedAt: now }, $inc: { authVersion: 1 } }, { session });
          if (updated.modifiedCount !== 1) throw invalidLink();
          await PasswordReset.updateMany({ userId: reset.userId, status: "PENDING" }, { $set: { status: "REVOKED" } }, { session });
        });
        return { message: "Your password has been reset. Sign in with your new password." };
      });
    },
  };
}

export const passwordResetService = createPasswordResetService(resendTransport);

import "server-only";

import { z } from "zod";
import { getServerConfig } from "../config/server.ts";
import { ApiError } from "../http/errors.ts";

export type EmailSettings = { origin: string; from: string; dailyLimit: number; monthlyLimit: number; testRecipient?: string };
export type EmailPayload = { from: string; to: string[]; subject: string; text: string };
export type SendOutcome = { status: "SENT"; providerMessageId: string } | { status: "FAILED" | "UNKNOWN"; code: "EMAIL_REJECTED" | "EMAIL_OUTCOME_UNKNOWN" };
export type EmailTransport = {
  preflight: () => EmailSettings;
  send: (payload: EmailPayload, idempotencyKey: string) => Promise<SendOutcome>;
};
export type ResetEmailTransport = EmailTransport;

export const resendTransport: ResetEmailTransport = {
  preflight() {
    const config = getServerConfig();
    // EMAIL_FROM accepts a plain mailbox, keeping header input bounded and unambiguous.
    if (!config.EMAIL_ENABLED || !config.RESEND_API_KEY || !config.APP_ORIGIN ||
        !z.email().safeParse(config.EMAIL_FROM).success) {
      throw new ApiError(503, "EMAIL_NOT_CONFIGURED", "Password reset email is currently unavailable. Please try again later.", true);
    }
    return { origin: config.APP_ORIGIN, from: config.EMAIL_FROM!, dailyLimit: config.EMAIL_DAILY_LIMIT,
      monthlyLimit: config.EMAIL_MONTHLY_LIMIT, testRecipient: config.EMAIL_TEST_RECIPIENT?.toLowerCase() };
  },
  async send(payload, idempotencyKey) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${getServerConfig().RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        const body: unknown = await response.json();
        const parsed = z.object({ id: z.string().min(1).max(256) }).safeParse(body);
        if (parsed.success) return { status: "SENT", providerMessageId: parsed.data.id };
      } else if (response.status >= 400 && response.status < 500 && ![408, 409].includes(response.status)) {
        // Known rejection, including provider rate/quota limits. Never log provider payloads.
        return { status: "FAILED", code: "EMAIL_REJECTED" };
      }
    } catch { /* A timeout/transport failure does not prove the email was rejected. */ }
    return { status: "UNKNOWN", code: "EMAIL_OUTCOME_UNKNOWN" };
  },
};

import { z } from "zod";

export const DEFAULT_THEME_KEY = "warm-ivory";
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

const name = z.string().trim().max(120, "Use no more than 120 characters.");
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid calendar date.").refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number(value.slice(0, 4)) >= 1 && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Enter a valid calendar date.");
const timezone = z.string().max(100).refine((value) => {
  if (value !== "UTC" && !value.includes("/")) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}, "Choose a valid time zone.");

export const creationKeySchema = z.uuid("A valid creation request ID is required.").transform((value) => value.toLowerCase());
export const createWeddingSchema = z.strictObject({
  couple: z.strictObject({ partnerOneName: name.optional(), partnerTwoName: name.optional() }).optional(),
  city: name.nullable().optional(),
  weddingDate: dateOnly.nullable().optional(),
  timezone: timezone.optional(),
  introduction: z.string().trim().max(4000).optional(),
  themeKey: z.literal(DEFAULT_THEME_KEY).optional(),
  overallBudgetPaise: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable().optional(),
});

export type CreateWeddingInput = z.infer<typeof createWeddingSchema>;
export type WeddingRole = "ADMIN" | "ORGANISER";
export type WeddingSummaryDTO = {
  id: string;
  couple: { partnerOneName: string | null; partnerTwoName: string | null };
  city: string | null; weddingDate: string | null; themeKey: string;
  status: "DRAFT" | "ACTIVE"; myRole: WeddingRole;
};
export type WeddingDTO = WeddingSummaryDTO & {
  timezone: string; introduction: string; coverPhotoId: string | null;
  guestAccessEnabled: boolean; overallBudgetPaise: number | null; currency: "INR";
  version: number; createdAt: string; updatedAt: string;
};

/** Explicit order/defaults make omitted and empty draft fields replay-equivalent. */
export function canonicalWeddingInput(input: CreateWeddingInput) {
  const resolvedZone = new Intl.DateTimeFormat("en", { timeZone: input.timezone || DEFAULT_TIMEZONE }).resolvedOptions().timeZone;
  return {
    couple: { partnerOneName: input.couple?.partnerOneName || null, partnerTwoName: input.couple?.partnerTwoName || null },
    city: input.city || null, weddingDate: input.weddingDate ?? null,
    timezone: resolvedZone === "Asia/Calcutta" ? DEFAULT_TIMEZONE : resolvedZone,
    introduction: input.introduction || "", themeKey: input.themeKey || DEFAULT_THEME_KEY,
    overallBudgetPaise: input.overallBudgetPaise ?? null,
  };
}

export function weddingTitle(couple: WeddingSummaryDTO["couple"]) {
  return [couple.partnerOneName, couple.partnerTwoName].filter(Boolean).join(" & ") || "Your wedding";
}

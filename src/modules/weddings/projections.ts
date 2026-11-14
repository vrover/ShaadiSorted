import "server-only";

import type { WeddingRecord } from "./models.ts";
import type { WeddingDTO, WeddingRole, WeddingSummaryDTO } from "./schemas.ts";

type Summary = Pick<WeddingRecord, "_id" | "couple" | "city" | "weddingDate" | "themeKey" | "status">;

export function projectWeddingSummary(wedding: Summary, myRole: WeddingRole): WeddingSummaryDTO {
  if (wedding.status !== "DRAFT" && wedding.status !== "ACTIVE") throw new Error("Unavailable wedding cannot be projected");
  return {
    id: wedding._id.toString(), couple: { partnerOneName: wedding.couple?.partnerOneName || null, partnerTwoName: wedding.couple?.partnerTwoName || null },
    city: wedding.city ?? null, weddingDate: wedding.weddingDate ?? null,
    themeKey: wedding.themeKey, status: wedding.status, myRole,
  };
}

export function projectWeddingDetail(wedding: WeddingRecord, myRole: WeddingRole): WeddingDTO {
  return {
    ...projectWeddingSummary(wedding, myRole), timezone: wedding.timezone, introduction: wedding.introduction,
    coverPhotoId: wedding.coverPhotoId?.toString() ?? null, guestAccessEnabled: wedding.status === "ACTIVE" && wedding.guestAccessEnabled,
    overallBudgetPaise: wedding.overallBudgetPaise ?? null, currency: wedding.currency, version: wedding.version,
    createdAt: wedding.createdAt.toISOString(), updatedAt: wedding.updatedAt.toISOString(),
  };
}

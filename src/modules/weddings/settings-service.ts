import "server-only";

import { Types } from "mongoose";

import { databaseOperation } from "../../lib/db/access.ts";
import { ApiError } from "../../lib/http/errors.ts";
import { Wedding } from "./models.ts";
import { projectWeddingDetail } from "./projections.ts";
import { readWeddingContext } from "./read-service.ts";
import { canonicalWeddingTimezone, weddingSettingsSchema, type WeddingSettingsInput } from "./schemas.ts";

function versionConflict(currentVersion: number) {
  return new ApiError(409, "VERSION_CONFLICT", "These details changed since you opened them. Review the latest version before saving again.", false, undefined, { currentVersion });
}

export async function updateWeddingSettings(token: string | undefined, weddingId: string, input: WeddingSettingsInput) {
  const { wedding } = await readWeddingContext(token, weddingId);
  const changes = weddingSettingsSchema.parse(input);
  if (changes.expectedVersion !== wedding.version) throw versionConflict(wedding.version);

  const couple = {
    partnerOneName: changes.couple?.partnerOneName === undefined ? wedding.couple.partnerOneName : changes.couple.partnerOneName || null,
    partnerTwoName: changes.couple?.partnerTwoName === undefined ? wedding.couple.partnerTwoName : changes.couple.partnerTwoName || null,
  };
  const next = {
    couple,
    city: changes.city === undefined ? wedding.city : changes.city || null,
    weddingDate: changes.weddingDate === undefined ? wedding.weddingDate : changes.weddingDate,
    timezone: changes.timezone === undefined ? wedding.timezone : canonicalWeddingTimezone(changes.timezone),
    introduction: changes.introduction ?? wedding.introduction,
    overallBudgetPaise: changes.overallBudgetPaise === undefined ? wedding.overallBudgetPaise : changes.overallBudgetPaise,
  };
  const invitationContentChanged = couple.partnerOneName !== wedding.couple.partnerOneName ||
    couple.partnerTwoName !== wedding.couple.partnerTwoName || next.city !== wedding.city ||
    next.weddingDate !== wedding.weddingDate || next.timezone !== wedding.timezone ||
    next.introduction !== wedding.introduction;

  // The version predicate makes this atomic even if two teammates read the same snapshot.
  const updated = await databaseOperation(() => Wedding.findOneAndUpdate(
    { _id: new Types.ObjectId(wedding.id), status: { $in: ["DRAFT", "ACTIVE"] }, version: changes.expectedVersion },
    { $set: next, $inc: { version: 1, ...(invitationContentChanged ? { invitationContentVersion: 1 } : {}) } },
    { returnDocument: "after", runValidators: true },
  ).lean().exec());
  if (!updated) {
    const latest = await readWeddingContext(token, weddingId);
    throw versionConflict(latest.wedding.version);
  }
  return projectWeddingDetail(updated, wedding.myRole);
}

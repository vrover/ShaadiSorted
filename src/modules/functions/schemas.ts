import { z } from "zod";
const optionalText = (max: number) => z.string().trim().max(max).default("");
const https = z.string().trim().max(2048).refine(v => { if (!v) return true; try { const u = new URL(v); return u.protocol === "https:" && !u.username && !u.password; } catch { return false; } }, "Enter a valid HTTPS link.").default("");
const instant = z.iso.datetime({ offset: true }).transform(v => new Date(v).toISOString());
export const functionInputSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter a function name.").max(120), startsAt: instant,
  endsAt: instant.nullable().default(null),
  venue: z.strictObject({ name: optionalText(200), address: optionalText(1000), mapUrl: https }).default({ name: "", address: "", mapUrl: "" }),
  dressCode: optionalText(200), guestInstructions: optionalText(4000), internalNotes: optionalText(4000), streamUrl: https,
}).refine(v => !v.endsAt || v.endsAt >= v.startsAt, { path: ["endsAt"], message: "End must be at or after the start." });
export const functionEditSchema = z.strictObject(functionInputSchema.shape).partial().extend({ expectedVersion: z.number().int().nonnegative(), status: z.enum(["SCHEDULED", "CANCELLED"]).optional() });
export type FunctionInput = z.output<typeof functionInputSchema>;
export type FunctionDTO = FunctionInput & { id: string; status: "SCHEDULED" | "CANCELLED"; version: number };

/** Local wall-clock input is interpreted in the wedding zone, never the device zone. */
export function localSchedule(value: string, timezone: string, occurrence: "earlier" | "later" = "earlier") {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error("Enter a complete date and time.");
  const naive = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(naive) || new Date(naive).toISOString().slice(0,16) !== value) throw new Error("Enter a valid date and time.");
  const format = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const wall = (ms: number) => format.format(new Date(ms)).replace(" ", "T");
  const offsets = new Set<number>();
  for (let hour = -48; hour <= 48; hour += 6) { const sample = naive + hour * 3600000; offsets.add(Date.parse(`${wall(sample)}Z`) - sample); }
  const matches = [...offsets].map(offset => naive - offset).filter(ms => wall(ms).slice(0,16) === value).sort((a,b) => a-b);
  if (!matches.length) throw new Error("This local time does not exist because the clocks change. Choose another time.");
  return new Date(occurrence === "later" ? matches.at(-1)! : matches[0]).toISOString();
}
export function scheduleInput(value: string, timezone: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value)).replace(" ", "T");
}

/** Preserve an unchanged saved instant; new wall-clock values use the first occurrence. */
export function scheduleFromInput(value:string,timezone:string,original?:string|null){
  return original&&scheduleInput(original,timezone)===value?original:localSchedule(value,timezone);
}

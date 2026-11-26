const rupeeInput = /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/;

// Parse the decimal text directly to avoid rounding at paise precision.
export function parseBudgetPaise(input: string): number | null | undefined {
  const value = input.trim();
  if (!value) return null;
  if (value.length > 32 || !rupeeInput.test(value)) return undefined;
  const [rupees, paise = ""] = value.replaceAll(",", "").split(".");
  const amount = BigInt(rupees) * 100n + BigInt(paise.padEnd(2, "0"));
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : undefined;
}

export function formatBudgetInput(paise: number | null): string {
  if (paise === null) return "";
  const amount = BigInt(paise);
  const rupees = new Intl.NumberFormat("en-IN").format(amount / 100n);
  return amount % 100n === 0n ? rupees : `${rupees}.${String(amount % 100n).padStart(2, "0")}`;
}

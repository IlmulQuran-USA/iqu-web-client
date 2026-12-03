import { monthlyCourses, type PriceKey } from "../../content/pricing.ts";

/*
 * Coupon codes as the live plugin makes them (iqu-registration 3.7.20,
 * read 27 Nov 2026): {SHORT}-{YYMMDD}-{RAND6}-{VALUE}, six random characters
 * from an alphabet without look-alikes (no 0, 1, I, L, O). PLUGIN-INVENTORY's
 * "RAND4" is wrong; the live code is followed. Pure: the random characters
 * come in from the caller (crypto on the server, the seed in the mock).
 */

export const COUPON_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/** The value segment: a whole percent ("25"), or F + whole dollars for a fixed discount ("F13"), as live generate_code. */
export const COUPON_PATTERN = /^[A-Z]{3}-\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}-F?\d+$/;

/** The plugin's short code per pricing key; "ALL" for a coupon on every course. */
export const COUPON_SHORT: Record<PriceKey | "ALL", string> = { ALL: "ALL", qaidah: "QAD", hifz: "HFZ", arabic: "ARB", tarjumatul_quran: "TRJ", islamic_studies: "ISL" };

/** Course choices on the coupon form: the pricing keys (one per rate), plus all courses. */
export const COUPON_COURSES: { key: PriceKey | "ALL"; label: string }[] = [
  { key: "ALL", label: "All courses" },
  ...[...new Map(monthlyCourses.map((c) => [c.priceKey, c])).values()].map((c) => ({ key: c.priceKey, label: c.priceKey === "qaidah" ? "Noorani Qaidah / Quran Nazirah" : c.label })),
];

/** Six characters from the alphabet, given six random bytes (or any numbers). */
export function rand6(bytes: ArrayLike<number>): string {
  let out = "";
  for (let i = 0; i < 6; i++) out += COUPON_ALPHABET[(bytes[i] ?? 0) % COUPON_ALPHABET.length];
  return out;
}

/** The label of a coupon's course key ("All courses", "Quran Hifz", …). */
export const couponCourseLabel = (key: string) => COUPON_COURSES.find((c) => c.key === key)?.label ?? key;

/**
 * "QAD-261203-7KQ2MX-25" · "ALL-261203-7KQ2MX-F13": the percent rounded, or F + the fixed discount's dollars rounded
 * (cents in, as stored); live generate_code, so $12.50 reads F13.
 */
export function couponCode(courseKey: string, ymd: string, type: "percent" | "fixed", value: number, random: string): string {
  const short = COUPON_SHORT[courseKey as PriceKey | "ALL"] ?? "ALL";
  const shown = type === "percent" ? String(Math.round(value)) : `F${Math.round(value / 100)}`;
  return `${short}-${ymd.slice(2, 10).replace(/-/g, "")}-${random}-${shown}`;
}

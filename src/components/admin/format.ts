import { dateIn, timeIn, zoneLabelIn } from "@/components/portal/format";

/*
 * Admin display rules (owner, 27 Nov 2026): money is kept in cents and always
 * shown as USD; every date and time carries its zone label. The admin works
 * in Central Time (CT), like the live board; dates are written 30 Aug 2026.
 */

export const ADMIN_ZONE = "America/Chicago";

/** "$70", "$33.60", "−$5", or "—" for none. */
export function money(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return "—";
  const sign = cents < 0 ? "−" : "";
  const abs = Math.abs(cents);
  const whole = abs % 100 === 0;
  return `${sign}$${(abs / 100).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** "27 Nov 2026, 4:15 PM CT". */
export function when(iso: string | null | undefined, zone = ADMIN_ZONE): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${dateIn(d, zone)}, ${timeIn(d, zone)} ${zoneLabelIn(zone, d)}`;
}

/** "27 Nov 2026" for a YYYY-MM-DD day (a calendar date has no zone). */
export function day(ymd: string | null | undefined): string {
  if (!ymd) return "—";
  return dateIn(new Date(`${ymd.slice(0, 10)}T12:00:00Z`), "UTC");
}

/** "Nov 2026" for "2026-11". */
export function month(ym: string): string {
  const d = new Date(`${ym}-15T12:00:00Z`);
  return `${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} ${d.getUTCFullYear()}`;
}

/** "Zakat", "Special" or "no fund" (a reduction without a fund: the ledger warns). */
export function fundName(fund: "zakat" | "special" | null | undefined): string {
  return fund === "zakat" ? "Zakat" : fund === "special" ? "Special" : "no fund";
}

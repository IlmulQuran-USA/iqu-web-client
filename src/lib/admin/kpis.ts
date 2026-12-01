import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import type { BillingAccount, BillingStatus } from "../../data/contracts/billing.ts";

/*
 * The admin's numbers (portal Batch 2): the live plugin's Payments (P8),
 * Billing Reports (P10), Donations (P21) and Dashboard (P1) cards, worked
 * out from one snapshot. Integer cents throughout; months as "2026-11".
 * Pure, so the page, its "How these numbers work" note and the tests agree.
 */

/** Statuses whose families are expected to pay this month. */
export const BILLED: BillingStatus[] = ["active", "past_due", "unpaid", "waiting_first_charge", "review", "bank_verification", "ending"];

export const monthOf = (iso: string) => iso.slice(0, 7);
export function shiftMonth(ym: string, by: number): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}
/** The last `n` months up to `ym`, oldest first. */
export const lastMonths = (ym: string, n: number) => Array.from({ length: n }, (_, i) => shiftMonth(ym, i - n + 1));

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
const paidIn = (b: BillingAccount, ym: string) => b.payments.filter((p) => (p.status === "paid" || p.status === "refunded") && monthOf(p.on) === ym);

/** Collected in a month: what was paid that month, less what was refunded of it. */
export function collected(s: AdminSnapshot, ym: string): number {
  return sum(s.billing, (b) => sum(paidIn(b, ym), (p) => p.amountCents - (p.refundedCents ?? (p.status === "refunded" ? p.amountCents : 0))));
}

export function refunded(s: AdminSnapshot, ym: string): number {
  return sum(s.billing, (b) => sum(paidIn(b, ym), (p) => p.refundedCents ?? (p.status === "refunded" ? p.amountCents : 0)));
}

export function paymentKpis(s: AdminSnapshot, ym: string) {
  const billed = s.billing.filter((b) => BILLED.includes(b.status));
  const expected = sum(billed, (b) => b.monthlyCents);
  const got = collected(s, ym);
  const outstanding = sum(s.billing, (b) => sum(b.owedMonths, (m) => m.amountCents)) + sum(s.billing, (b) => sum(b.payments.filter((p) => p.status === "failed" && p.month === ym), (p) => p.amountCents));
  const recurring = sum(s.billing.filter((b) => b.status === "active"), (b) => b.monthlyCents);
  const families = billed.length;
  return {
    collected: got,
    lastMonth: collected(s, shiftMonth(ym, -1)),
    expected,
    outstanding,
    /** Whole percent, or null with nothing expected. */
    rate: expected ? Math.round((got / expected) * 100) : null,
    families,
    recurring,
    average: families ? Math.round(expected / families) : 0,
  };
}

/** Billing Reports' month cards (P10). Waived comes from the audit trail (each waiver is logged with its amount). */
export function monthCards(s: AdminSnapshot, ym: string) {
  return {
    collected: collected(s, ym),
    billed: sum(s.billing, (b) => sum(b.payments.filter((p) => p.month === ym), (p) => p.amountCents)),
    outstanding: sum(s.billing, (b) => sum(b.owedMonths.filter((m) => m.month <= ym), (m) => m.amountCents)),
    refunded: refunded(s, ym),
    notSetUp: sum(s.billing.filter((b) => b.status === "not_sent" || b.status === "link_sent"), (b) => b.monthlyCents),
    waived: sum(s.audit.filter((a) => a.action === "fam.waive" && monthOf(a.at) === ym), (a) => a.amountCents ?? 0),
  };
}

/** Student billing's four cards (P4). */
export function billingCards(s: AdminSnapshot) {
  const monthly = s.registrations.filter((r) => r.program === "monthly" && !r.archived && !r.leftAt);
  const running = s.billing.filter((b) => ["active", "free_month", "waiting_first_charge"].includes(b.status));
  const notSetUp = s.billing.filter((b) => b.status === "not_sent" || b.status === "link_sent");
  const problems = s.billing.filter((b) => ["past_due", "unpaid", "review", "bank_verification"].includes(b.status) || b.owedMonths.length > 0);
  return { students: monthly.length, active: running.length, notSetUpCents: sum(notSetUp, (b) => b.monthlyCents), notSetUp: notSetUp.length, problems: problems.length };
}

/* ── Donations (read only, P21) ──────────────────────────────────────── */

const net = (d: AdminSnapshot["donations"][number]) => (d.status === "failed" || d.status === "pending" ? 0 : d.amountCents - d.refundedCents);

export function donationKpis(s: AdminSnapshot) {
  const ym = monthOf(s.now);
  const counted = s.donations.filter((d) => d.status !== "failed" && d.status !== "pending");
  return {
    net: sum(counted, net),
    thisMonth: sum(counted.filter((d) => monthOf(d.at) === ym), net),
    count: counted.length,
    donors: new Set(counted.map((d) => d.email)).size,
    recurring: counted.filter((d) => d.recurring).length,
    average: counted.length ? Math.round(sum(counted, (d) => d.amountCents) / counted.length) : 0,
  };
}

/** Per month: gross, refunded, net (the reconciliation table under the chart). */
export function donationMonths(s: AdminSnapshot, n = 12) {
  return lastMonths(monthOf(s.now), n).map((ym) => {
    const ds = s.donations.filter((d) => monthOf(d.at) === ym && d.status !== "failed" && d.status !== "pending");
    const gross = sum(ds, (d) => d.amountCents);
    const back = sum(ds, (d) => d.refundedCents);
    return { month: ym, gross, refunded: back, net: gross - back, count: ds.length };
  });
}

/** Group donations' net by a key (campaign, method, type, size). */
export function donationsBy(s: AdminSnapshot, key: (d: AdminSnapshot["donations"][number]) => string) {
  const m = new Map<string, number>();
  for (const d of s.donations) if (d.status !== "failed" && d.status !== "pending") m.set(key(d), (m.get(key(d)) ?? 0) + net(d));
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
}

/* ── Dashboard (P1) ──────────────────────────────────────────────────── */

export function dashboard(s: AdminSnapshot) {
  const ym = monthOf(s.anchor);
  const regs = s.registrations.filter((r) => !r.archived);
  const thisMonth = regs.filter((r) => monthOf(r.createdAt) === ym);
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const end = new Date(`${s.anchor}T23:59:59Z`).getTime() - (5 - i) * 7 * 86_400_000;
    const start = end - 7 * 86_400_000;
    const n = regs.filter((r) => {
      const t = new Date(r.createdAt).getTime();
      return t > start && t <= end;
    }).length;
    return { label: new Date(start + 86_400_000).toISOString().slice(0, 10), value: n };
  });
  const referral = new Map<string, number>();
  for (const r of regs) if (r.referral) referral.set(r.referral, (referral.get(r.referral) ?? 0) + 1);
  const status = new Map<string, number>();
  for (const r of regs) status.set(r.status, (status.get(r.status) ?? 0) + 1);
  const funnel = {
    started: regs.filter((r) => r.createdVia === "public" && r.program === "monthly").length,
    cardPending: regs.filter((r) => r.status === "card_pending").length,
    review: regs.filter((r) => r.status === "pending_review").length,
    enrolled: regs.filter((r) => r.createdVia === "public" && r.program === "monthly" && ["enrolled", "confirmed", "paid"].includes(r.status)).length,
  };
  return {
    total: regs.length,
    month: { website: thisMonth.filter((r) => r.createdVia === "public").length, imported: thisMonth.filter((r) => r.createdVia === "import").length, admin: thisMonth.filter((r) => r.createdVia === "admin").length },
    summer: { l1: regs.filter((r) => r.program === "summer_l1").length, l2: regs.filter((r) => r.program === "summer_l2").length },
    weekend: { fresh: regs.filter((r) => r.program === "weekend_new").length, existing: regs.filter((r) => r.program === "weekend_existing").length },
    stripeThisMonth: collected(s, ym),
    funnel,
    status: [...status.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    weeks,
    referral: [...referral.entries()].map(([label, value]) => ({ label: label.replace("_", " / "), value })).sort((a, b) => b.value - a.value),
    recent: [...regs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8),
    birthdays: regs.filter((r) => r.dob && r.dob.slice(5) === s.anchor.slice(5)),
  };
}

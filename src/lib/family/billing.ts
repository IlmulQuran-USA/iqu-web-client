import { courseById } from "../../content/pricing.ts";
import type { BillingAccount, BillingStatus, Fund, HelpLevel, Payment } from "../../data/contracts/billing.ts";
import type { Student } from "../../data/contracts/people.ts";

/*
 * What a family sees on its billing page (portal Batch 3; plan §4.3
 * /p/billing). The rules, in one pure module so the page, the overview and
 * the tests agree:
 *
 *   - the free first month: nothing is charged; the first charge is the first
 *     1st on or after its end (PRODUCT decision 4, K1);
 *   - every charge falls on the 1st (K1): a date that is not a 1st is moved
 *     to the next 1st, never shown as another day;
 *   - one line per child that pays, with the help with fees shown honestly
 *     ("Help with fees: 30% from the Zakat fund · $100 → $70");
 *   - a fully funded child is a scholarship card, never a $0 line, and a
 *     family where everyone is funded has no total, no next charge and no
 *     payment method (spec §7D.3, PRODUCT principle 3);
 *   - no sibling discount line (PRODUCT decision 2);
 *   - a failed payment or months still owed: plain words and what to do next,
 *     following the Tuition & refunds policy (/legal/refund §5);
 *   - receipts are IQU's own (owner, 24 Nov 2026: IQU-branded receipts).
 */

export type Tone = "info" | "warning" | "danger";

export type BillingNotice = {
  tone: Tone;
  title: string;
  body: string[];
  /** What to do next. */
  actions: { label: string; href: string; primary?: boolean }[];
};

export type PaidLine = {
  studentId: string;
  name: string;
  course: string;
  daysPerWeek: number;
  fullCents: number;
  monthlyCents: number;
  help: { level: Exclude<HelpLevel, "full">; fund: Fund | null } | null;
};

export type ScholarshipCard = { studentId: string; name: string; course: string; fund: Fund | null };

export type HistoryRow =
  | { kind: "free"; id: string; from: string; to: string }
  | { kind: "payment"; id: string; month: string; on: string; amountCents: number; refundedCents: number; status: Payment["status"]; attempts: number; failureReason: string | null };

export type FamilyBilling = {
  status: BillingStatus;
  lines: PaidLine[];
  scholarships: ScholarshipCard[];
  /** Everyone is fully funded: no total, no charge, no method. */
  allFunded: boolean;
  totalCents: number;
  nextCharge: { on: string; totalCents: number; perChild: { studentId: string; name: string; cents: number }[]; includesOwed: boolean } | null;
  method: BillingAccount["method"];
  owed: { month: string; amountCents: number }[];
  owedCents: number;
  inFreeMonth: boolean;
  notice: BillingNotice | null;
  history: HistoryRow[];
};

export const fundLabel = (fund: Fund | null) => (fund === "zakat" ? "the Zakat fund" : fund === "special" ? "the Special fund" : "our scholarship fund");

/** YYYY-MM-DD → the same day if it is a 1st, else the next 1st (K1). */
export function onTheFirst(ymd: string): string {
  if (ymd.endsWith("-01")) return ymd;
  const [y, m] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

/** "2026-11" → "November 2026". */
export function monthLong(ym: string): string {
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `${names[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
}

/** YYYY-MM-DD → "1 Jan 2027". */
export function dayText(ymd: string): string {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${Number(ymd.slice(8, 10))} ${names[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`;
}

/** "$70" or "$33.60". */
export function usd(cents: number): string {
  const whole = cents % 100 === 0;
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** "Help with fees: 30% from the Zakat fund". */
export function helpText(help: NonNullable<PaidLine["help"]>): string {
  return `Help with fees: ${help.level}% from ${fundLabel(help.fund)}`;
}

/** For an adult learner's own billing (Batch 4): links into /s and words addressed to her. */
export type BillingAudience = { base: "/p" | "/s"; self: boolean };
const FAMILY: BillingAudience = { base: "/p", self: false };

export function familyBilling(account: BillingAccount, children: Pick<Student, "id" | "firstName">[], today: string, audience: BillingAudience = FAMILY): FamilyBilling {
  const name = (id: string) => children.find((c) => c.id === id)?.firstName ?? "Your child";
  const lines: PaidLine[] = [];
  const scholarships: ScholarshipCard[] = [];
  for (const l of account.lines) {
    const course = courseById(l.courseId).label;
    if (l.help?.level === "full" || l.monthlyCents === 0) {
      scholarships.push({ studentId: l.studentId, name: name(l.studentId), course, fund: l.help?.fund ?? null });
      continue;
    }
    lines.push({
      studentId: l.studentId,
      name: name(l.studentId),
      course,
      daysPerWeek: l.daysPerWeek,
      fullCents: l.fullCents,
      monthlyCents: l.monthlyCents,
      // Narrowed above: a line that reaches here is not a full scholarship.
      help: l.help ? { level: l.help.level as Exclude<HelpLevel, "full">, fund: l.help.fund } : null,
    });
  }
  const allFunded = lines.length === 0 && scholarships.length > 0;
  const totalCents = lines.reduce((sum, l) => sum + l.monthlyCents, 0);
  const owed = [...account.owedMonths].sort((a, b) => a.month.localeCompare(b.month));
  const owedCents = owed.reduce((sum, o) => sum + o.amountCents, 0);
  const free = account.freeMonth ?? null;
  const inFreeMonth = !!free && today >= free.from && today < free.to;

  // The next charge: always a 1st; with one earlier month owed, it is charged with the new month (policy §5); never more than one.
  let nextCharge: FamilyBilling["nextCharge"] = null;
  if (!allFunded && account.nextChargeOn && totalCents > 0) {
    const carried = owed.length === 1 ? owed[0].amountCents : 0;
    nextCharge = {
      on: onTheFirst(account.nextChargeOn),
      totalCents: totalCents + carried,
      perChild: lines.map((l) => ({ studentId: l.studentId, name: l.name, cents: l.monthlyCents })),
      includesOwed: carried > 0,
    };
  }

  const history: HistoryRow[] = [...account.payments]
    .sort((a, b) => b.month.localeCompare(a.month))
    .map((p) => ({ kind: "payment" as const, id: p.id, month: p.month, on: p.on, amountCents: p.amountCents, refundedCents: p.refundedCents ?? (p.status === "refunded" ? p.amountCents : 0), status: p.status, attempts: p.attempts, failureReason: p.failureReason }));
  if (free && !allFunded) history.push({ kind: "free", id: "free-month", from: free.from, to: free.to });

  return {
    status: account.status,
    lines,
    scholarships,
    allFunded,
    totalCents: allFunded ? 0 : totalCents,
    nextCharge,
    method: allFunded ? null : account.method,
    owed,
    owedCents,
    inFreeMonth,
    notice: billingNotice(account, { allFunded, inFreeMonth, nextCharge, owed, owedCents, free }, audience),
    history,
  };
}

function billingNotice(
  a: BillingAccount,
  x: { allFunded: boolean; inFreeMonth: boolean; nextCharge: FamilyBilling["nextCharge"]; owed: FamilyBilling["owed"]; owedCents: number; free: { from: string; to: string } | null },
  audience: BillingAudience,
): BillingNotice | null {
  const PAY = { label: "Pay now", href: `${audience.base}/billing/pay` };
  const UPDATE = { label: "Update payment method", href: `${audience.base}/billing/payment-method` };
  const TALK = { label: "Message our team", href: `${audience.base}/messages/new?topic=billing` };
  const forYou = audience.self ? "for you" : "for your family";
  if (x.allFunded) return null;
  const lastFailed = [...a.payments].sort((p, q) => q.month.localeCompare(p.month)).find((p) => p.status === "failed");
  if (x.owed.length) {
    const months = x.owed.map((o) => monthLong(o.month)).join(" and ");
    const body = [
      `${months} ${x.owed.length === 1 ? "is" : "are"} still unpaid: ${usd(x.owedCents)} in all.`,
      x.owed.length === 1 && x.nextCharge
        ? `If it is still unpaid on ${dayText(x.nextCharge.on)}, it is charged together with the new month, in one payment of ${usd(x.nextCharge.totalCents)}.`
        : "We never charge more than one earlier month with a new one. Our team will contact you to agree how to settle the rest.",
      `Classes continue while we sort it out together. If paying it all at once is difficult ${forYou}, please talk to us: in some cases our team can waive an earlier month.`,
    ];
    return { tone: "danger", title: "Some earlier months are unpaid", body, actions: [{ ...PAY, primary: true }, UPDATE, TALK] };
  }
  if (a.status === "past_due" && lastFailed) {
    return {
      tone: "danger",
      title: `Your payment for ${monthLong(lastFailed.month)} didn’t go through`,
      body: [
        `${lastFailed.failureReason ?? "The payment was declined."} We have tried ${lastFailed.attempts === 1 ? "once" : `${lastFailed.attempts} times`} and will try again automatically over the next few days.`,
        "You can pay now, or switch to another card or bank account. Classes continue while we sort it out together.",
      ],
      actions: [{ ...PAY, primary: true }, UPDATE, TALK],
    };
  }
  if (x.inFreeMonth && x.free) {
    return {
      tone: "info",
      title: "Your free first month",
      body: [`Nothing is charged until ${x.nextCharge ? dayText(x.nextCharge.on) : "the 1st after your free month"}. We email you a reminder 7 days before. To stop, tell us before ${dayText(x.free.to)} and nothing is charged.`],
      actions: [],
    };
  }
  const plain: Partial<Record<BillingStatus, BillingNotice>> = {
    waiting_first_charge: { tone: "info", title: "Your first payment is coming up", body: [`Your free month has ended. Your first payment is on ${x.nextCharge ? dayText(x.nextCharge.on) : "the next 1st"}. We email you a reminder 7 days before.`], actions: [] },
    link_sent: { tone: "warning", title: "Add a payment method", body: ["We emailed you a secure link to add a card or bank account. Nothing is charged until your free month ends."], actions: [{ ...UPDATE, label: "Add a payment method", primary: true }] },
    not_sent: { tone: "info", title: "Billing is being set up", body: ["Our team will send you a secure link to add a payment method. Nothing is charged before then."], actions: [] },
    bank_verification: { tone: "warning", title: "Your bank account is being verified", body: ["Your bank is confirming the account. This usually takes 1–2 working days. Nothing else is needed from you unless we contact you."], actions: [] },
    review: { tone: "info", title: "Our team is checking your billing", body: ["We are checking an amount on your account. Nothing extra is charged while we check, and we will contact you if we need anything."], actions: [TALK] },
    paused: { tone: "info", title: "Billing is paused", body: ["Your classes and billing are paused. Billing restarts on the date we agreed with you."], actions: [TALK] },
    ending: { tone: "info", title: "Classes end this month", body: ["As you asked, classes and billing stop at the end of this month. Nothing more is charged."], actions: [TALK] },
    canceled: { tone: "info", title: "Billing has stopped", body: ["There are no more charges on this account. Your payment history and receipts stay here."], actions: [] },
  };
  return plain[a.status] ?? null;
}

/* ── Preview only: the same page in another billing state (dev, owner review) ── */

export const PREVIEW_STATES = ["past_due", "unpaid", "free_month", "all_funded"] as const;
export type PreviewState = (typeof PREVIEW_STATES)[number];
export const PREVIEW_LABEL: Record<PreviewState, string> = {
  past_due: "Payment failed",
  unpaid: "Unpaid months",
  free_month: "Free month",
  all_funded: "Everyone funded",
};

/**
 * The family's own account shown in another state, so the owner can review
 * each state on the preview (mock only; never on a live account). The lines
 * keep their real courses and help; only the status, payments and dates move.
 */
export function previewAccount(a: BillingAccount, state: PreviewState, today: string): BillingAccount {
  const month = today.slice(0, 7);
  const prev = (ym: string) => {
    const [y, m] = ym.split("-").map(Number);
    return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  };
  const next = onTheFirst(`${month}-02`);
  const paid = a.payments.filter((p) => p.month < prev(month));
  switch (state) {
    case "past_due":
      return {
        ...a,
        status: "past_due",
        nextChargeOn: next,
        payments: [{ id: "preview-failed", month, amountCents: a.monthlyCents, status: "failed", on: `${month}-03`, attempts: 2, failureReason: "Your bank declined the card." }, ...a.payments.filter((p) => p.month !== month)],
        owedMonths: [],
      };
    case "unpaid":
      return {
        ...a,
        status: "unpaid",
        nextChargeOn: next,
        payments: [
          { id: "preview-owed-1", month, amountCents: a.monthlyCents, status: "failed", on: `${month}-01`, attempts: 4, failureReason: "Your bank declined the card." },
          { id: "preview-owed-2", month: prev(month), amountCents: a.monthlyCents, status: "failed", on: `${prev(month)}-01`, attempts: 4, failureReason: "Your bank declined the card." },
          ...paid,
        ],
        owedMonths: [
          { month: prev(month), amountCents: a.monthlyCents },
          { month, amountCents: a.monthlyCents },
        ],
      };
    case "free_month": {
      const from = `${month}-${today.slice(8, 10) > "20" ? "15" : "01"}`;
      const to = addDaysYmd(from, 30);
      return { ...a, status: "free_month", nextChargeOn: onTheFirst(to), payments: [], owedMonths: [], freeMonth: { from, to } };
    }
    case "all_funded":
      return {
        ...a,
        status: "active",
        lines: a.lines.map((l) => ({ ...l, help: { level: "full", fund: l.help?.fund ?? "zakat" }, monthlyCents: 0 })),
        monthlyCents: 0,
        nextChargeOn: null,
        method: null,
        payments: [],
        owedMonths: [],
        freeMonth: null,
      };
  }
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

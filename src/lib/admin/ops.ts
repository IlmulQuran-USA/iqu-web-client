import { courseById, monthlyFee, monthlyFeeForKey, type CourseId } from "../../content/pricing.ts";
import type { AdminSnapshot, AuditEntry, Coupon, RegistrationRecord } from "../../data/contracts/admin.ts";
import type { BillingAccount, BillingStatus, Fund, HelpLevel } from "../../data/contracts/billing.ts";
import type { RegistrationStatus } from "../../data/contracts/registrations.ts";
import type { Role } from "../auth/session.ts";
import type { FamilyOpBody } from "../../data/contracts/family.ts";
import { applyFamilyOp, FAMILY_OPS, type FamilyOp } from "../family/ops.ts";
import { BULK_MAX, bulkOutcome, emailBlockedReason } from "./billing-emails.ts";
import { COUPON_PATTERN, couponCourseLabel as courseLabelForKey } from "./coupons.ts";

/*
 * Every admin action as data (portal Batch 2). One shape for the mock (the
 * session's changes, kept per signed-in session; owner answer 1) and the live
 * adapter (each op becomes a database write and, for money, a Stripe call).
 *
 *   validateOp  the rules: who may do it, what it needs (owner rules of
 *               27 Nov 2026: refunds and waivers only for billing admins;
 *               every money action needs a reason; a fund change applies to
 *               new months only; the billing day is the 1st)
 *   applyOp     its effect on a snapshot, always with an audit entry
 *
 * Pure: no I/O, no clock (the op carries its own time). Unit-tested in
 * ops.test.ts.
 */

export type Actor = { name: string; roles: Role[] };

export const REFUND_REASONS = ["Charged by mistake", "Charged twice", "Class not held", "Cancelled within 48 hours", "Other"] as const;
export const STOP_REASONS = ["Moved", "Financial", "Schedule", "Not satisfied", "Other"] as const;

export type OpBody =
  | { k: "reg.status"; ref: string; status: RegistrationStatus }
  | { k: "reg.note"; ref: string; note: string }
  | { k: "reg.resolve"; ref: string; reasonId: string; note: string }
  | { k: "reg.existing"; ref: string; value: boolean; reason: string }
  | { k: "reg.course"; ref: string; courseId: CourseId; days: number; reason: string }
  | { k: "reg.agreedFee"; ref: string; cents: number | null; fund: Fund | null; reason: string }
  | { k: "reg.fund"; ref: string; fund: Fund | null; reason: string }
  | { k: "reg.coupon"; ref: string; code: string | null; reason: string }
  | { k: "reg.family"; ref: string; familyId: string; reason: string }
  | { k: "reg.archive"; ref: string; archived: boolean }
  | { k: "reg.delete"; ref: string; typedName: string }
  | { k: "reg.class"; ref: string; teacherId: string; zoomUrl: string; host: string; days: string[]; time: string }
  | { k: "fam.link"; familyId: string; channel: "email" | "whatsapp" }
  /** Live "Send email to selected" (3.7.22): the email of each family's kind, at most 25 families. */
  | { k: "fam.bulkEmail"; familyIds: string[] }
  | { k: "fam.reset"; familyId: string }
  | { k: "fam.sync"; familyId: string }
  | { k: "fam.billing"; familyId: string; action: "stop" | "resume" | "cancel" | "end_scholarship" | "remove"; studentId?: string; reason: string }
  | { k: "fam.left"; ref: string; reason: string }
  | { k: "fam.return"; ref: string }
  | { k: "fam.waive"; familyId: string; month: string; reason: string }
  | { k: "fam.refund"; familyId: string; paymentId: string; cents: number; reason: string }
  | { k: "fam.reviewed"; familyId: string; alertId: string }
  | { k: "billing.create"; refs: string[]; firstCharge: string; send: "email" | "copy" }
  | { k: "coupon.create"; code: string; occasion: string; description: string; courseKey: string; type: "percent" | "fixed"; value: number; maxUses: number; expiresOn: string }
  | { k: "coupon.toggle"; code: string }
  | { k: "coupon.delete"; code: string }
  | { k: "ledger.backfill" }
  | { k: "scholarship"; ref: string; decision: "approve" | "decline"; level: HelpLevel | null; fund: Fund | null; reason: string }
  | { k: "app.status"; target: string; status: "new" | "contacted" | "closed" }
  | {
      k: "student.add";
      ref: string;
      firstName: string;
      lastName: string;
      /** YYYY-MM-DD or "" (age 4 to 100, live rule). */
      dob: string;
      email: string;
      whatsapp: string;
      /** Required under 18 (live rule). */
      guardianName: string;
      courseId: CourseId | null;
      days: number;
      preferredDays: string[];
      /** The usual class window in the family's zone (IANA), or null. */
      window: { from: string; to: string; zone: string } | null;
      agreedCents: number | null;
      zakat: boolean;
      note: string;
      reason: string;
      /** "Save anyway" past the duplicate guard. */
      force: boolean;
    }
  | { k: "import"; sha: string; file: string; rows: ImportRow[] }
  | { k: "teacher.zoom"; teacherId: string; account: string }
  | { k: "feedback.note"; target: string; note: string }
  | { k: "message.reply"; threadId: string; text: string }
  | { k: "settings"; patch: Record<string, unknown>; reason: string }
  | { k: "donations.sync" }
  | { k: "flag.resolve"; target: string; note: string };

/** The op's own id, time and author; an op body never has an "id" field of its own (it would be overwritten), so targets are named "target". */
export type Op = (OpBody | FamilyOpBody) & { id: string; at: string; actor: string; roles: Role[] };

/** One student from a checked import file (src/lib/admin/import.ts): only rows that passed the checks. */
export type ImportRow = {
  first: string;
  last: string;
  guardian: string;
  email: string;
  whatsapp: string;
  courseId: CourseId | null;
  days: number;
  agreedCents: number | null;
  fund: Fund | null;
  note: string;
};
export const IMPORT_MAX_ROWS = 500;

/** Ops that change what a family pays or is charged: each needs a reason and is logged with it. */
export const MONEY_OPS = new Set<OpBody["k"]>([
  "reg.existing",
  "reg.course",
  "reg.agreedFee",
  "reg.fund",
  "reg.coupon",
  "reg.family",
  "fam.billing",
  "fam.left",
  "fam.waive",
  "fam.refund",
  "scholarship",
  "student.add",
]);

/** Billing admins only (the live plugin's IQU_REFUND_USERS: the two named admins). */
export const BILLING_ADMIN_OPS = new Set<OpBody["k"]>(["fam.refund", "fam.waive"]);
export const BILLING_ADMIN_ONLY = "Refunds and waivers are limited to the two named billing admins (faijullah and muhammadnurulahsan).";

/** Why this admin may not refund or waive (shown beside the disabled button), or null when they may. */
export function billingAdminGate(roles: Role[]): string | null {
  return roles.includes("billing_admin") ? null : BILLING_ADMIN_ONLY;
}

const MAX_AGREED_CENTS = 500_000;
const RUNNING: BillingStatus[] = ["link_sent", "free_month", "waiting_first_charge", "active", "past_due", "unpaid", "paused", "review", "bank_verification"];
/** Live IQU_Billing_Stop::STOPPABLE: the statuses Stop billing (and Remove one student) work in. */
/** The most students one family billing record can carry (live MAX_KIDS; owner, 3 Dec 2026). */
export const MAX_KIDS = 6;

const STOPPABLE: BillingStatus[] = ["free_month", "waiting_first_charge", "active", "past_due", "unpaid", "paused", "review", "bank_verification"];

/* ── Helpers ─────────────────────────────────────────────────────────── */

export const reg = (s: AdminSnapshot, ref: string) => s.registrations.find((r) => r.reference === ref);
export const billingOf = (s: AdminSnapshot, familyId: string | null) => (familyId ? s.billing.find((b) => b.familyId === familyId) : undefined);
/** A stored record is priced by its plugin key, as the plugin does (pricing.ts monthlyFeeForKey): imported and admin rows included. */
export const fullFeeCents = (r: Pick<RegistrationRecord, "courseId" | "daysPerWeek">): number | null => {
  if (!r.courseId) return null;
  const dollars = monthlyFeeForKey(courseById(r.courseId).priceKey, r.daysPerWeek);
  return dollars === null ? null : dollars * 100;
};
/** "2026-12": the first month a change made at `iso` can apply to (the next 1st, K1). */
export const nextMonth = (iso: string) => {
  const [y, m] = iso.slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
};
const monthText = (ym: string) => `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
/** True while a family's billing runs (archive and delete wait for it to stop). */
export const billingRuns = (b: BillingAccount | undefined) => Boolean(b && RUNNING.includes(b.status));
/**
 * A Stripe subscription exists (the card step is done): every status after "link sent" (live billing_running: a
 * stripe_subscription_id is set). Before that, a price change is allowed; the live adapter closes the family's open
 * Checkout page first and prices the account again (live IQU_Billing_Service::change_amount).
 */
export const subscribed = (b: BillingAccount | undefined) => Boolean(b && b.status !== "not_sent" && b.status !== "link_sent");

/* ── Price guards (live 3.7.11: one discount at a time; nothing changes once Stripe bills) ─────────────────── */

const STRIPE_LOCK = (what: string) => `Monthly billing is already running in Stripe, so the ${what} cannot be changed here.`;

/**
 * Why this price action is refused on this record, or null when it is allowed: the live plugin's own rules and words
 * (class-iqu-admin.php handle_set_existing_student / change_course / set_agreed_fee / apply_coupon / remove_coupon).
 * validateOp and the student page's disabled buttons both read it.
 */
export function priceGuard(s: AdminSnapshot, r: RegistrationRecord, action: "existing" | "course" | "agreedFee" | "clearFee" | "couponApply" | "couponRemove"): string | null {
  const b = billingOf(s, r.familyId);
  switch (action) {
    case "existing":
      if (r.program !== "monthly" || r.createdVia !== "public") return "Only an enrollment from the website can be marked as an existing student.";
      return b ? "Billing is already set up for this student, so this can no longer be changed." : null;
    case "course":
      return r.courseId && subscribed(b) ? STRIPE_LOCK("course") : null;
    case "agreedFee":
      if (subscribed(b)) return STRIPE_LOCK("fee");
      return r.couponCode ? "An agreed fee cannot be set while a coupon is applied. Remove the coupon first." : null;
    case "clearFee":
      return subscribed(b) ? STRIPE_LOCK("fee") : null;
    case "couponApply":
      if (subscribed(b)) return STRIPE_LOCK("coupon");
      if (r.agreedFeeCents !== null) return "A coupon cannot be applied while an agreed fee is set. Clear the agreed fee first.";
      return r.couponCode ? "Remove the current coupon first." : null;
    case "couponRemove":
      return subscribed(b) ? STRIPE_LOCK("coupon") : null;
  }
}

/** Change course with a coupon on the record: the coupon must fit the new course (live course_coupon). */
function courseCouponError(s: AdminSnapshot, r: RegistrationRecord, courseId: CourseId): string | null {
  if (!r.couponCode || r.agreedFeeCents !== null) return null;
  const c = s.coupons.find((x) => x.code === r.couponCode);
  if (!c) return "The coupon on this record no longer exists. Remove the coupon first.";
  if (c.courseKey === "ALL" || c.courseKey === courseById(courseId).priceKey) return null;
  return `This coupon is for ${courseLabelForKey(c.courseKey)} only. Remove the coupon first.`;
}

/**
 * Remove one student from a family's billing (live IQU_Billing_Stop::removable, 3.7.7 Part AI): only while a Stripe
 * subscription bills two or more students; the last paid student stops billing for the whole family (Stop billing).
 */
export function removeGuard(b: BillingAccount | undefined): string | null {
  if (!b || !subscribed(b) || !STOPPABLE.includes(b.status)) return "Removing one student works only while monthly billing runs in Stripe. Before that, change the student's record instead.";
  return b.lines.length < 2 ? "This is the only student on the family's billing. Use Stop billing instead." : null;
}

/** True when this student is the last one the family pays for: removing them stops billing for the whole family. */
export const lastPaidLine = (b: BillingAccount, studentId: string) => {
  const paid = b.lines.filter((l) => l.monthlyCents > 0);
  return paid.length === 1 && paid[0].studentId === studentId;
};

function reasonError(reason: string | undefined): string | null {
  const r = (reason ?? "").trim();
  if (r.length < 3) return "Give a reason (at least a few words): every money action is logged with one.";
  if (r.length > 300) return "Keep the reason under 300 characters.";
  return null;
}

/** Whole years from a YYYY-MM-DD birth date to a YYYY-MM-DD day, or null for a bad date. */
export function ageOn(dob: string, on: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(Date.parse(`${dob}T12:00:00Z`))) return null;
  let age = Number(on.slice(0, 4)) - Number(dob.slice(0, 4));
  if (on.slice(5) < dob.slice(5)) age--;
  return age;
}

/* ── The rules ───────────────────────────────────────────────────────── */

export function validateOp(op: OpBody, s: AdminSnapshot, actor: Actor): string | null {
  if (!actor.roles.includes("admin")) return "Only admins can do this.";
  if (BILLING_ADMIN_OPS.has(op.k) && !actor.roles.includes("billing_admin")) return BILLING_ADMIN_ONLY;
  if (MONEY_OPS.has(op.k)) {
    const e = reasonError((op as { reason?: string }).reason);
    if (e) return e;
  }
  const r = "ref" in op && op.k !== "student.add" ? reg(s, op.ref) : undefined;
  if ("ref" in op && op.k !== "student.add" && !r) return "This enrollment no longer exists.";

  switch (op.k) {
    case "reg.status":
      if (!["pending", "card_pending", "pending_review", "enrolled", "paid", "contacted", "confirmed", "cancelled", "expired"].includes(op.status)) return "Choose a status.";
      // Live status_allowed_for: only a website enrollment has a card step to wait for.
      return op.status === "card_pending" && r!.createdVia !== "public" && r!.status !== "card_pending" ? "Card pending is only for enrollments from the website: this student was added by the team or imported." : null;
    case "reg.existing":
      return priceGuard(s, r!, "existing");
    case "reg.note":
      return op.note.length > 2000 ? "Keep the note under 2,000 characters." : null;
    case "reg.resolve": {
      const reason = r!.reviewReasons.find((x) => x.id === op.reasonId);
      if (!reason) return "This review reason no longer exists.";
      if (reason.resolvedAt) return "This reason is already resolved.";
      return op.note.trim().length < 3 ? "Say how it was resolved (a short note)." : null;
    }
    case "reg.course":
      try {
        monthlyFee(courseById(op.courseId), op.days);
      } catch (e) {
        return (e as Error).message;
      }
      return priceGuard(s, r!, "course") ?? courseCouponError(s, r!, op.courseId);
    case "reg.agreedFee": {
      if (op.cents === null) return priceGuard(s, r!, "clearFee"); // clearing the agreed fee
      const locked = priceGuard(s, r!, "agreedFee");
      if (locked) return locked;
      if (!Number.isInteger(op.cents) || op.cents < 0 || op.cents > MAX_AGREED_CENTS) return "Enter the agreed monthly fee in dollars, at most $5,000.";
      const full = fullFeeCents(r!);
      if ((full === null || op.cents < full) && !op.fund) return "A reduced fee needs a fund: Zakat or Special.";
      return null;
    }
    case "reg.fund":
      if (r!.agreedFeeCents === null && !r!.couponCode) return "Only a reduced fee or a scholarship has a fund.";
      return op.fund === r!.agreedFeeFund ? "This is already the fund." : null;
    case "reg.coupon": {
      if (op.code === null) return r!.couponCode ? priceGuard(s, r!, "couponRemove") : "No coupon to remove.";
      const locked = priceGuard(s, r!, "couponApply");
      if (locked) return locked;
      const c = s.coupons.find((x) => x.code === op.code);
      if (!c) return "That code is not a coupon.";
      if (c.status !== "active") return "That coupon is disabled.";
      if (c.expiresOn < s.anchor) return "That coupon has expired.";
      if (c.maxUses > 0 && c.used >= c.maxUses) return "That coupon is used up.";
      if (c.courseKey !== "ALL" && r!.courseId && courseById(r!.courseId).priceKey !== c.courseKey) return "That coupon is for another course.";
      return null;
    }
    case "reg.family": {
      const b = billingOf(s, op.familyId);
      if (!b) return "Choose a family that has billing.";
      // Live MAX_KIDS = 6 (IQU_Billing_Family), kept by the owner on 3 Dec 2026.
      if (b.lines.length >= MAX_KIDS) return `This family already has ${MAX_KIDS} students on billing, the most one billing record can have.`;
      if (b.lines.some((l) => l.studentId === r!.studentId && r!.studentId)) return "This student is already on that family's billing.";
      return r!.courseId ? null : "Set the course first.";
    }
    case "reg.archive":
      if (op.archived && billingRuns(billingOf(s, r!.familyId)) && r!.program === "monthly" && !r!.archived) return "Stop billing first: this student's family billing is running.";
      return null;
    case "reg.delete": {
      if (op.typedName.trim().toLowerCase() !== `${r!.firstName} ${r!.lastName}`.toLowerCase()) return "Type the student's full name to confirm.";
      const b = billingOf(s, r!.familyId);
      if (b && b.payments.length) return "This student has billing history: archive instead of deleting.";
      if (s.ledger.some((l) => l.reference === op.ref)) return "This student has Zakat/Special ledger rows: archive instead of deleting.";
      return null;
    }
    case "reg.class":
      if (!s.teachers.some((t) => t.id === op.teacherId)) return "Choose a teacher.";
      if (!/^https:\/\/([a-z0-9-]+\.)?zoom\.us\/[^\s]+$/i.test(op.zoomUrl)) return "Paste the Zoom meeting link (https://…zoom.us/…).";
      if (!op.days.length) return "Choose the class days.";
      if (op.host && !s.zoomAccounts.some((a) => a.id === op.host)) return "Choose a Zoom host account from the pool.";
      return /^\d{2}:\d{2}$/.test(op.time) ? null : "Choose the class time.";
    case "fam.link":
      if (!billingOf(s, op.familyId)) return "This family has no billing yet.";
      // Live send_email: no email without a valid address (WhatsApp still works).
      return op.channel === "email" ? emailBlockedReason(s.families.find((f) => f.id === op.familyId)?.email) : null;
    case "fam.bulkEmail": {
      // Live handle_bulk_email: each family once; nothing, or more than 25, sends nothing.
      const ids = [...new Set(op.familyIds.filter(Boolean))];
      if (!ids.length) return "Nothing was selected.";
      if (ids.length > BULK_MAX) return `Please choose at most ${BULK_MAX} families at a time. Nothing was sent.`;
      return null;
    }
    case "fam.reset":
    case "fam.sync":
    case "fam.reviewed":
      return billingOf(s, op.familyId) ? null : "This family has no billing yet.";
    case "fam.billing": {
      const b = billingOf(s, op.familyId);
      if (!b) return "This family has no billing yet.";
      if (op.action === "resume" && !["ending", "paused", "canceled"].includes(b.status)) return "Billing is not stopped.";
      if ((op.action === "stop" || op.action === "cancel") && !billingRuns(b)) return "Billing is not running.";
      if ((op.action === "remove" || op.action === "end_scholarship") && !b.lines.some((l) => l.studentId === op.studentId)) return "Choose a student on this family's billing.";
      if (op.action === "remove") return removeGuard(b);
      if (op.action === "end_scholarship" && !b.lines.some((l) => l.studentId === op.studentId && l.help)) return "This student has no scholarship or reduced fee.";
      return null;
    }
    case "fam.left":
      return r!.leftAt ? "Already marked as left." : null;
    case "fam.return":
      return r!.leftAt ? null : "This student has not left.";
    case "fam.waive": {
      const b = billingOf(s, op.familyId);
      return b?.owedMonths.some((m) => m.month === op.month) ? null : "That month is not owed.";
    }
    case "fam.refund": {
      const b = billingOf(s, op.familyId);
      const p = b?.payments.find((x) => x.id === op.paymentId);
      if (!p || p.status !== "paid") return "Only a paid payment can be refunded.";
      if (!(REFUND_REASONS as readonly string[]).some((x) => op.reason.startsWith(x))) return "Choose a refund reason.";
      const left = p.amountCents - (p.refundedCents ?? 0);
      if (!Number.isInteger(op.cents) || op.cents <= 0) return "Enter the amount to refund.";
      return op.cents > left ? `At most ${usd(left)} can still be refunded on this payment.` : null;
    }
    case "billing.create": {
      if (!op.refs.length) return "Choose at least one student.";
      if (op.refs.length > 25) return "Send to at most 25 families at a time.";
      if (!/^\d{4}-\d{2}-01$/.test(op.firstCharge)) return "The first charge is always on the 1st of a month (K1).";
      if (op.firstCharge < `${nextMonth(s.now)}-01`) return "The first charge must be a coming 1st.";
      for (const ref of op.refs) {
        const x = reg(s, ref);
        if (!x) return `${ref} no longer exists.`;
        if (!x.courseId) return `${x.firstName} ${x.lastName} has no course: choose a course first.`;
      }
      return null;
    }
    case "coupon.create": {
      if (!op.occasion.trim() || op.occasion.length > 150) return "Give the occasion (up to 150 characters).";
      if (op.description.length > 500) return "Keep the description under 500 characters.";
      if (!(op.value > 0)) return "The value must be more than zero.";
      if (op.type === "percent" && op.value > 100) return "A percentage is at most 100.";
      if (op.type === "fixed" && op.value > 1_000_000) return "A fixed discount is at most $10,000.";
      if (!Number.isInteger(op.maxUses) || op.maxUses < 0 || op.maxUses > 9999) return "Max uses is 0 (unlimited) to 9,999.";
      if (op.expiresOn < s.anchor) return "The expiry date can't be in the past.";
      if (!COUPON_PATTERN.test(op.code)) return "The code must follow the live format (six random characters).";
      return s.coupons.some((c) => c.code === op.code) ? "That code already exists; try again." : null;
    }
    case "coupon.toggle":
    case "coupon.delete":
      return s.coupons.some((c) => c.code === op.code) ? null : "That coupon no longer exists.";
    case "scholarship":
      if (op.decision === "approve" && (!op.level || !op.fund)) return "Choose the help and its fund.";
      return null;
    case "student.add": {
      if (!op.firstName.trim() || !op.lastName.trim()) return "Enter the student's first and last name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(op.email)) return "Enter a valid email address.";
      if (op.whatsapp.replace(/\D/g, "").length < 7) return "Enter a WhatsApp number with country code.";
      if (op.courseId) {
        try {
          monthlyFee(courseById(op.courseId), op.days);
        } catch (e) {
          return (e as Error).message;
        }
      }
      if (op.agreedCents !== null && (!Number.isInteger(op.agreedCents) || op.agreedCents < 0 || op.agreedCents > MAX_AGREED_CENTS)) return "The agreed fee is at most $5,000 a month.";
      const age = op.dob ? ageOn(op.dob, s.anchor) : null;
      if (op.dob && (age === null || age < 4 || age > 100)) return "Check the date of birth: the student must be 4 to 100 years old.";
      if (age !== null && age < 18 && !op.guardianName.trim()) return "A student under 18 needs a parent or guardian.";
      if (op.preferredDays.length > op.days) return `Choose at most ${op.days} preferred ${op.days === 1 ? "day" : "days"} (the classes per week).`;
      if (op.window && (!/^\d{2}:\d{2}$/.test(op.window.from) || !/^\d{2}:\d{2}$/.test(op.window.to) || op.window.from >= op.window.to)) return "The class window must start before it ends.";
      const dup = s.registrations.some((x) => x.program === "monthly" && `${x.firstName} ${x.lastName}`.toLowerCase() === `${op.firstName} ${op.lastName}`.toLowerCase() && x.email === op.email.toLowerCase());
      return dup && !op.force ? "Already in the enrollment records (same name and email). Tick “Save anyway” to add them again." : null;
    }
    case "import": {
      if (!op.rows.length) return "No students passed the checks.";
      if (op.rows.length > IMPORT_MAX_ROWS) return `The file has more than ${IMPORT_MAX_ROWS} students. Split it into smaller files.`;
      // One import per checked file (the live plugin's claim): the same file again is refused.
      if (s.audit.some((a) => a.action === "import" && a.entityId === op.sha.slice(0, 12))) return "This file is already imported. Check the enrollments, and upload it again only if students are missing.";
      for (const row of op.rows) {
        if (!row.first || !row.last || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return `${row.first} ${row.last}: a name or email is missing.`;
        if (!Number.isInteger(row.days) || row.days < 1 || row.days > 7) return `${row.first} ${row.last}: classes per week must be 1 to 7.`;
        if (row.agreedCents !== null && (!Number.isInteger(row.agreedCents) || row.agreedCents < 0 || row.agreedCents > MAX_AGREED_CENTS)) return `${row.first} ${row.last}: the agreed fee is at most $5,000 a month.`;
        // Checked again: records may have changed since the file was checked.
        if (s.registrations.some((x) => x.program === "monthly" && x.firstName.toLowerCase() === row.first.toLowerCase() && x.lastName.toLowerCase() === row.last.toLowerCase() && x.email.toLowerCase() === row.email.toLowerCase()))
          return `${row.first} ${row.last} is already in the enrollment records (same name and email). Nothing was imported; upload the file again to check it.`;
      }
      return null;
    }
    case "teacher.zoom":
      return s.teachers.some((t) => t.id === op.teacherId) && s.zoomAccounts.some((a) => a.id === op.account) ? null : "Choose a teacher and a Zoom account from the pool.";
    case "app.status":
      if (!s.applications.some((a) => a.id === op.target)) return "That application no longer exists.";
      return ["new", "contacted", "closed"].includes(op.status) ? null : "Choose a status.";
    case "feedback.note":
      return s.feedback.some((f) => f.id === op.target) ? null : "That feedback no longer exists.";
    case "message.reply":
      if (!s.threads.some((t) => t.id === op.threadId)) return "That conversation no longer exists.";
      return op.text.trim().length ? null : "Write a reply.";
    case "settings": {
      if ("billingDay" in op.patch) return "The billing day is the 1st (K1) and can't be changed here.";
      const t = op.patch.thresholds as AdminSnapshot["settings"]["thresholds"] | undefined;
      if (t && !(t.presentPercent > t.partialPercent && t.partialPercent > 0 && t.presentPercent <= 100)) return "Present must be above Partial, and both between 1 and 100.";
      const hero = op.patch.homeHero as AdminSnapshot["settings"]["homeHero"] | undefined;
      if (hero) {
        if (!["A", "B", "C"].includes(hero.concept)) return "Choose a hero concept.";
        if (!hero.headline.trim() || hero.headline.length > 70) return "The headline is 1 to 70 characters.";
        if (hero.subhead.length > 180) return "The subhead is at most 180 characters.";
      }
      for (const k of ["summerFeeCents", "summerSupportedCents"] as const) {
        if (k in op.patch && (!Number.isInteger(op.patch[k]) || (op.patch[k] as number) < 0 || (op.patch[k] as number) > 100_000)) return "Enter a Summer fee in dollars, at most $1,000.";
      }
      if (t && (!Number.isInteger(t.noShowAlertMinutes) || t.noShowAlertMinutes < 1 || t.noShowAlertMinutes > 60)) return "The no-show alert is 1 to 60 minutes after the start.";
      // Zelle end date (live iqu_billing_zelle_end_date; editable, owner 3 Dec 2026): a real date, or empty to clear it.
      if ("zelleEndDate" in op.patch) {
        const z = op.patch.zelleEndDate;
        if (z !== null && !(typeof z === "string" && /^\d{4}-\d{2}-\d{2}$/.test(z) && new Date(`${z}T00:00:00Z`).toISOString().slice(0, 10) === z)) return "That date is not valid. Nothing was saved.";
      }
      if ("countryCheck" in op.patch && !["off", "monitor", "enforce"].includes(String(op.patch.countryCheck))) return "Choose off, monitor or enforce.";
      if (t || "summerFeeCents" in op.patch || "summerSupportedCents" in op.patch || "freePaymentStep" in op.patch || "receiptsBy" in op.patch || "countryCheck" in op.patch || "zelleEndDate" in op.patch) return reasonError(op.reason);
      return null;
    }
    case "flag.resolve":
      return s.flags.some((f) => f.id === op.target) ? (op.note.trim().length < 3 ? "Add a short note on what was decided." : null) : "That flag no longer exists.";
    default:
      return null;
  }
}

/* ── Effects ─────────────────────────────────────────────────────────── */

function audit(s: AdminSnapshot, op: Op, entity: string, entityId: string, before: string | null, after: string | null, amountCents: number | null = null) {
  const entry: AuditEntry = {
    id: `au-${op.id}`,
    at: op.at,
    actor: op.actor,
    actorRoles: op.roles,
    action: op.k,
    entity,
    entityId,
    amountCents,
    reason: (op as { reason?: string }).reason ?? (op as { note?: string }).note ?? null,
    before,
    after,
  };
  s.audit.unshift(entry);
}

function lineOf(s: AdminSnapshot, r: RegistrationRecord) {
  return billingOf(s, r.familyId)?.lines.find((l) => l.studentId === r.studentId && r.studentId);
}

function recomputeFamily(b: BillingAccount) {
  b.monthlyCents = b.lines.reduce((sum, l) => sum + l.monthlyCents, 0);
}

const nearestLevel = (full: number, cents: number): HelpLevel => {
  if (cents <= 0) return "full";
  const off = (1 - cents / full) * 100;
  return ([30, 45, 50] as const).reduce((a, b) => (Math.abs(b - off) < Math.abs(a - off) ? b : a));
};

function nextRef(s: AdminSnapshot): string {
  const max = Math.max(...s.registrations.map((r) => Number(r.reference.slice(4)) || 0), 9000);
  return `IQU-${max + 1}`;
}

/** Applies a validated op to the snapshot (in place) and records it in the audit trail. */
/** The next free reference (mock numbers start above 9000). */
export { nextRef };

export function applyOp(s: AdminSnapshot, op: Op): void {
  // A family's own change (portal Batch 3): src/lib/family/ops.ts.
  if (FAMILY_OPS.has(op.k as FamilyOpBody["k"])) return applyFamilyOp(s, op as FamilyOp);
  const body = op as OpBody & { id: string; at: string; actor: string; roles: Role[] };
  return applyAdminOp(s, body);
}

function applyAdminOp(s: AdminSnapshot, op: OpBody & { id: string; at: string; actor: string; roles: Role[] }): void {
  const r = "ref" in op ? reg(s, op.ref) : undefined;
  switch (op.k) {
    case "reg.status":
      audit(s, op, "registration", op.ref, r!.status, op.status);
      r!.status = op.status;
      return;
    case "reg.note":
      audit(s, op, "registration", op.ref, r!.adminNote || null, op.note);
      r!.adminNote = op.note;
      return;
    case "reg.resolve": {
      const reason = r!.reviewReasons.find((x) => x.id === op.reasonId)!;
      reason.resolvedAt = op.at;
      reason.resolvedBy = op.actor;
      reason.note = op.note;
      audit(s, op, "registration", op.ref, `open: ${reason.reason}`, "resolved");
      return;
    }
    case "reg.existing":
      audit(s, op, "registration", op.ref, String(r!.existingStudent), String(op.value));
      r!.existingStudent = op.value;
      return;
    case "reg.course": {
      const before = r!.courseId ? `${courseById(r!.courseId).label} · ${r!.daysPerWeek} days` : "no course";
      r!.courseId = op.courseId;
      r!.daysPerWeek = op.days;
      const line = lineOf(s, r!);
      const full = fullFeeCents(r!)!;
      if (line) {
        line.courseId = op.courseId;
        line.daysPerWeek = op.days;
        line.fullCents = full;
        line.monthlyCents = r!.agreedFeeCents ?? full;
        recomputeFamily(billingOf(s, r!.familyId)!);
      }
      audit(s, op, "registration", op.ref, before, `${courseById(op.courseId).label} · ${op.days} days`, full);
      return;
    }
    case "reg.agreedFee": {
      const full = fullFeeCents(r!);
      const before = r!.agreedFeeCents === null ? "standard fee" : `${usd(r!.agreedFeeCents)}${r!.agreedFeeFund ? ` (${r!.agreedFeeFund})` : ""}`;
      r!.agreedFeeCents = op.cents;
      r!.agreedFeeFund = op.cents === null ? null : op.fund;
      r!.fundFrom = op.cents === null ? null : nextMonth(op.at);
      const line = lineOf(s, r!);
      if (line && full !== null) {
        line.monthlyCents = op.cents ?? full;
        line.help = op.cents === null || op.cents >= full ? null : { level: nearestLevel(full, op.cents), fund: op.fund };
        recomputeFamily(billingOf(s, r!.familyId)!);
      }
      audit(s, op, "registration", op.ref, before, op.cents === null ? "standard fee" : `${usd(op.cents)}${op.fund ? ` (${op.fund})` : ""}`, op.cents);
      return;
    }
    case "reg.fund": {
      // New months only: the ledger's past rows keep the fund they were written with (owner answer 13).
      const before = r!.agreedFeeFund ?? "no fund";
      r!.agreedFeeFund = op.fund;
      r!.fundFrom = nextMonth(op.at);
      const line = lineOf(s, r!);
      if (line?.help) line.help = { ...line.help, fund: op.fund };
      audit(s, op, "registration", op.ref, before, `${op.fund ?? "no fund"} from ${r!.fundFrom}`);
      return;
    }
    case "reg.coupon":
      audit(s, op, "registration", op.ref, r!.couponCode, op.code);
      if (op.code) {
        const c = s.coupons.find((x) => x.code === op.code)!;
        c.used++;
      } else if (r!.couponCode) {
        const c = s.coupons.find((x) => x.code === r!.couponCode);
        if (c && c.used > 0) c.used--;
      }
      r!.couponCode = op.code;
      return;
    case "reg.family": {
      const b = billingOf(s, op.familyId)!;
      const full = fullFeeCents(r!)!;
      b.lines.push({ studentId: r!.studentId ?? r!.reference, courseId: r!.courseId!, daysPerWeek: r!.daysPerWeek, fullCents: full, help: null, monthlyCents: r!.agreedFeeCents ?? full });
      recomputeFamily(b);
      audit(s, op, "registration", op.ref, r!.familyId, op.familyId, r!.agreedFeeCents ?? full);
      r!.familyId = op.familyId;
      return;
    }
    case "reg.archive":
      audit(s, op, "registration", op.ref, String(r!.archived), String(op.archived));
      r!.archived = op.archived;
      return;
    case "reg.delete":
      audit(s, op, "registration", op.ref, `${r!.firstName} ${r!.lastName}`, "deleted");
      s.registrations = s.registrations.filter((x) => x.reference !== op.ref);
      return;
    case "reg.class":
      audit(s, op, "registration", op.ref, r!.classSetup ? "class set up" : null, `teacher ${op.teacherId} · ${op.days.join(", ")} ${op.time} CT · host ${op.host || "not chosen"}`);
      r!.classSetup = { teacherId: op.teacherId, zoomUrl: op.zoomUrl, meetingId: op.zoomUrl.match(/\/j\/(\d+)/)?.[1] ?? null, host: op.host || null, days: op.days, time: op.time, zone: "America/Chicago" };
      if (r!.status !== "enrolled") r!.status = "enrolled";
      return;
    case "fam.link": {
      const fa = s.familyAdmin.find((x) => x.familyId === op.familyId);
      if (fa) {
        if (op.channel === "email") fa.linkEmailedAt = op.at;
        else fa.linkWhatsappAt = op.at;
        fa.linkOutdated = false;
      }
      const b = billingOf(s, op.familyId)!;
      if (b.status === "not_sent") b.status = "link_sent";
      audit(s, op, "family", op.familyId, null, op.channel === "email" ? "link emailed (preview: nothing sent)" : "marked as sent on WhatsApp");
      return;
    }
    case "fam.bulkEmail": {
      // One outcome per family, decided before any change (the check page shows the same list); each logged.
      const outcomes = [...new Set(op.familyIds.filter(Boolean))].map((id) => bulkOutcome(s, id));
      for (const o of outcomes) {
        if (o.sent) {
          const fa = s.familyAdmin.find((x) => x.familyId === o.familyId);
          if (fa) {
            fa.linkEmailedAt = op.at;
            fa.linkOutdated = false;
          }
          const b = billingOf(s, o.familyId)!;
          if (b.status === "not_sent") b.status = "link_sent";
        }
        audit(s, { ...op, id: `${op.id}-${o.familyId}` }, "family", o.familyId, null, `bulk email: ${o.sent ? `${o.subject} (preview: nothing sent)` : o.text}`);
      }
      return;
    }
    case "fam.reset": {
      const fa = s.familyAdmin.find((x) => x.familyId === op.familyId);
      if (fa) fa.linkOutdated = true;
      audit(s, op, "family", op.familyId, null, "payment link reset: the old link no longer works");
      return;
    }
    case "fam.sync":
      s.familyAdmin.find((x) => x.familyId === op.familyId)?.events.unshift({ at: op.at, text: "Synced from Stripe: status and next charge match" });
      audit(s, op, "family", op.familyId, null, "synced from Stripe (read only)");
      return;
    case "fam.billing": {
      const b = billingOf(s, op.familyId)!;
      const before = b.status;
      if (op.action === "stop") b.status = "ending";
      if (op.action === "resume") b.status = "active";
      if (op.action === "cancel") {
        b.status = "canceled";
        b.nextChargeOn = null;
        for (const x of s.registrations) if (x.familyId === op.familyId && x.program === "monthly") x.status = "cancelled";
      }
      if (op.action === "remove") {
        // Live remove_student: the last student the family pays for is Stop billing for the whole family.
        if (lastPaidLine(b, op.studentId!)) b.status = "ending";
        else {
          b.lines = b.lines.filter((l) => l.studentId !== op.studentId);
          recomputeFamily(b);
        }
      }
      if (op.action === "end_scholarship") {
        const line = b.lines.find((l) => l.studentId === op.studentId)!;
        line.help = null;
        line.monthlyCents = line.fullCents;
        recomputeFamily(b);
        const rr = s.registrations.find((x) => x.studentId === op.studentId);
        if (rr) {
          rr.agreedFeeCents = null;
          rr.agreedFeeFund = null;
          rr.fundFrom = null;
        }
      }
      s.familyAdmin.find((x) => x.familyId === op.familyId)?.events.unshift({ at: op.at, text: `Billing: ${op.action.replace("_", " ")} (${op.reason})` });
      audit(s, op, "family", op.familyId, before, `${op.action}${op.studentId ? ` · ${op.studentId}` : ""} → ${b.status}`);
      return;
    }
    case "fam.left":
      audit(s, op, "registration", op.ref, null, "left");
      r!.leftAt = op.at;
      return;
    case "fam.return":
      audit(s, op, "registration", op.ref, "left", "back on billing");
      r!.leftAt = null;
      return;
    case "fam.waive": {
      const b = billingOf(s, op.familyId)!;
      const owed = b.owedMonths.find((m) => m.month === op.month)!;
      b.owedMonths = b.owedMonths.filter((m) => m.month !== op.month);
      s.familyAdmin.find((x) => x.familyId === op.familyId)?.events.unshift({ at: op.at, text: `${monthText(op.month)} waived` });
      audit(s, op, "family", op.familyId, `owes ${op.month}`, "waived", owed.amountCents);
      return;
    }
    case "fam.refund": {
      const b = billingOf(s, op.familyId)!;
      const p = b.payments.find((x) => x.id === op.paymentId)!;
      p.refundedCents = (p.refundedCents ?? 0) + op.cents;
      if (p.refundedCents >= p.amountCents) p.status = "refunded";
      s.familyAdmin.find((x) => x.familyId === op.familyId)?.events.unshift({ at: op.at, text: `Refund of ${usd(op.cents)} for ${monthText(p.month)} (preview: nothing was refunded)` });
      audit(s, op, "payment", op.paymentId, usd(p.amountCents), `refunded ${usd(op.cents)}`, op.cents);
      return;
    }
    case "fam.reviewed": {
      const a = s.familyAdmin.find((x) => x.familyId === op.familyId)?.alerts.find((x) => x.id === op.alertId);
      if (a) a.reviewed = true;
      audit(s, op, "family", op.familyId, a?.kind ?? null, "reviewed");
      return;
    }
    case "billing.create": {
      for (const ref of op.refs) {
        const x = reg(s, ref)!;
        const fam = x.familyId ? billingOf(s, x.familyId) : undefined;
        if (fam) {
          if (fam.status === "not_sent") fam.status = "link_sent";
          const fa = s.familyAdmin.find((f) => f.familyId === fam.familyId);
          if (fa && op.send === "email") fa.linkEmailedAt = op.at;
          fam.nextChargeOn = op.firstCharge;
        } else {
          // A new family billing account for a student with none.
          const familyId = `f-new-${x.reference}`;
          const full = fullFeeCents(x)!;
          const monthly = x.agreedFeeCents ?? full;
          s.billing.push({ id: `b-${familyId}`, familyId, status: "link_sent", lines: [{ studentId: x.studentId ?? x.reference, courseId: x.courseId!, daysPerWeek: x.daysPerWeek, fullCents: full, help: null, monthlyCents: monthly }], monthlyCents: monthly, nextChargeOn: op.firstCharge, method: null, payments: [], owedMonths: [] });
          s.familyAdmin.push({ familyId, linkEmailedAt: op.send === "email" ? op.at : null, linkWhatsappAt: null, linkOutdated: false, alerts: [], events: [{ at: op.at, text: "Billing created; payment link ready" }] });
          s.families.push({ id: familyId, guardianName: x.guardianName ?? `${x.firstName} ${x.lastName}`, email: x.email, city: "", region: "", country: x.countryRes === "Canada" ? "CA" : "US", zone: x.window?.zone ?? "America/Chicago", studentIds: [] });
          x.familyId = familyId;
        }
        audit(s, op, "registration", ref, null, `billing created, first charge ${op.firstCharge}${op.send === "email" ? " (preview: no email sent)" : " (message copied)"}`);
      }
      return;
    }
    case "coupon.create": {
      const c: Coupon = { code: op.code, occasion: op.occasion, description: op.description, courseKey: op.courseKey, type: op.type, value: op.value, expiresOn: op.expiresOn, maxUses: op.maxUses, used: 0, status: "active", createdAt: op.at };
      s.coupons.unshift(c);
      audit(s, op, "coupon", op.code, null, `${op.type === "percent" ? `${op.value}%` : usd(op.value)} · ${op.occasion}`);
      return;
    }
    case "coupon.toggle": {
      const c = s.coupons.find((x) => x.code === op.code)!;
      c.status = c.status === "active" ? "disabled" : "active";
      audit(s, op, "coupon", op.code, c.status === "active" ? "disabled" : "active", c.status);
      return;
    }
    case "coupon.delete":
      s.coupons = s.coupons.filter((x) => x.code !== op.code);
      audit(s, op, "coupon", op.code, "existed", "deleted");
      return;
    case "ledger.backfill": {
      // Insert-ignore: only months with no row yet are written; existing rows are never recalculated.
      const month = s.anchor.slice(0, 7);
      let added = 0;
      for (const x of s.registrations) {
        if (x.agreedFeeCents === null || !x.agreedFeeFund) continue;
        // A month that already has a row keeps it (whatever its fund); a month before a fund change takes no new-fund row.
        if (s.ledger.some((l) => l.reference === x.reference && l.month === month)) continue;
        if (x.fundFrom && month < x.fundFrom) continue;
        const full = fullFeeCents(x);
        if (full === null || full <= x.agreedFeeCents) continue;
        s.ledger.unshift({ month, reference: x.reference, studentName: `${x.firstName} ${x.lastName}`, kind: x.agreedFeeFund, reason: "agreed_fee", amountCents: full - x.agreedFeeCents });
        added++;
      }
      audit(s, op, "ledger", month, null, `${added} rows added`);
      return;
    }
    case "scholarship": {
      if (op.decision === "approve") {
        const full = fullFeeCents(r!) ?? 0;
        const cents = op.level === "full" ? 0 : Math.round((full * (100 - (op.level as number))) / 100);
        r!.agreedFeeCents = cents;
        r!.agreedFeeFund = op.fund;
        r!.fundFrom = nextMonth(op.at);
        for (const x of r!.reviewReasons) if (!x.resolvedAt && (x.reason === "help" || x.reason === "aid_request")) Object.assign(x, { resolvedAt: op.at, resolvedBy: op.actor, note: `Approved: ${op.level === "full" ? "full scholarship" : `${op.level}% off`}` });
        audit(s, op, "registration", op.ref, r!.helpRequest ? `asked ${r!.helpRequest.level === "full" ? "full" : `${r!.helpRequest.level}%`}` : null, `approved ${op.level === "full" ? "full scholarship" : `${op.level}% off`} (${op.fund})`, cents);
      } else {
        for (const x of r!.reviewReasons) if (!x.resolvedAt && (x.reason === "help" || x.reason === "aid_request")) Object.assign(x, { resolvedAt: op.at, resolvedBy: op.actor, note: `Declined: ${op.reason}` });
        audit(s, op, "registration", op.ref, "help requested", "declined");
      }
      r!.helpRequest = r!.helpRequest ? { ...r!.helpRequest } : null;
      return;
    }
    case "app.status": {
      const a = s.applications.find((x) => x.id === op.target)!;
      audit(s, op, "application", op.target, a.status, op.status);
      a.status = op.status;
      return;
    }
    case "student.add": {
      const ref = op.ref || nextRef(s);
      const full = op.courseId ? monthlyFee(courseById(op.courseId), op.days) * 100 : null;
      s.registrations.unshift({
        reference: ref, studentId: null, familyId: null, program: "monthly", status: "enrolled", createdVia: "admin", createdAt: op.at,
        firstName: op.firstName.trim(), lastName: op.lastName.trim(), dob: op.dob || null, age: op.dob ? ageOn(op.dob, op.at.slice(0, 10)) : null, guardianName: op.guardianName.trim() || null,
        email: op.email.trim().toLowerCase(), whatsapp: op.whatsapp.trim(), countryRes: "United States", countryOrigin: null, ipCountry: null,
        languages: [], quranLevel: null, teacherPref: null, courseId: op.courseId, daysPerWeek: op.days, preferredDays: op.preferredDays, window: op.window,
        sessionMinutes: null, referral: null, consents: { terms: null, timing: null, marketing: false },
        existingStudent: true, // added by an admin: an existing student, no free month (owner Q13)
        helpRequest: null, agreedFeeCents: op.agreedCents, agreedFeeFund: op.agreedCents !== null && full !== null && op.agreedCents < full ? (op.zakat ? "zakat" : "special") : null,
        fundFrom: null, couponCode: null, reviewReasons: [], adminNote: op.note, archived: false, leftAt: null, summer: null, classSetup: null,
      });
      audit(s, op, "registration", ref, null, `added: ${op.firstName} ${op.lastName}`, op.agreedCents ?? full);
      return;
    }
    case "import": {
      for (const row of op.rows) {
        const ref = nextRef(s);
        s.registrations.unshift({
          reference: ref, studentId: null, familyId: null, program: "monthly", status: "enrolled", createdVia: "import", createdAt: op.at,
          firstName: row.first, lastName: row.last, dob: null, age: null, guardianName: row.guardian || null, email: row.email.toLowerCase(), whatsapp: row.whatsapp, countryRes: "United States",
          countryOrigin: null, ipCountry: null, languages: [], quranLevel: null, teacherPref: null, courseId: row.courseId,
          daysPerWeek: row.days, preferredDays: [], window: null, sessionMinutes: null, referral: null, consents: { terms: null, timing: null, marketing: false },
          // An imported student is an existing student: no free month (owner Q13).
          existingStudent: true, helpRequest: null, agreedFeeCents: row.agreedCents, agreedFeeFund: row.fund, fundFrom: null, couponCode: null, reviewReasons: [],
          adminNote: `Imported from ${op.file} by ${op.actor}. ${row.note}`.trim(), archived: false, leftAt: null, summer: null, classSetup: null,
        });
      }
      audit(s, op, "import", op.sha.slice(0, 12), null, `${op.rows.length} students imported from ${op.file}`);
      return;
    }
    case "teacher.zoom": {
      const t = s.teachers.find((x) => x.id === op.teacherId)!;
      audit(s, op, "teacher", op.teacherId, t.zoomAccount, op.account);
      t.zoomAccount = op.account;
      t.zoomLinked = true;
      return;
    }
    case "feedback.note": {
      const f = s.feedback.find((x) => x.id === op.target)!;
      audit(s, op, "feedback", op.target, f.note || null, op.note);
      f.note = op.note;
      return;
    }
    case "message.reply": {
      const t = s.threads.find((x) => x.id === op.threadId)!;
      const id = `r-${op.id}`;
      t.messages.push({ id, from: "admin", name: op.actor, at: op.at, text: op.text.trim() });
      t.readUpTo = id;
      audit(s, op, "message", op.threadId, null, "replied (preview: nothing sent)");
      return;
    }
    case "settings": {
      const before = JSON.stringify(Object.fromEntries(Object.keys(op.patch).map((k) => [k, (s.settings as Record<string, unknown>)[k]])));
      Object.assign(s.settings, op.patch);
      audit(s, op, "settings", Object.keys(op.patch).join(", "), before, JSON.stringify(op.patch));
      return;
    }
    case "donations.sync":
      s.settings.lastDonationSync = op.at;
      audit(s, op, "donations", "zeffy", null, "synced (preview: read-only sample)");
      return;
    case "flag.resolve": {
      const f = s.flags.find((x) => x.id === op.target)!;
      f.resolved = true;
      audit(s, op, "flag", op.target, f.title, `resolved: ${op.note}`);
      return;
    }
  }
}

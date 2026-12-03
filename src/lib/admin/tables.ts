import { courseById } from "../../content/pricing.ts";
import type { AdminSnapshot, AuditEntry, Coupon, Donation, RegistrationRecord, TeacherApplication, WaitlistEntry } from "../../data/contracts/admin.ts";
import type { BillingAccount } from "../../data/contracts/billing.ts";
import { billingOf, billingRuns, fullFeeCents } from "./ops.ts";

/*
 * Every admin list, defined once (portal Batch 2): its rows, search, filters,
 * sortable columns and export values. The page and its export both run
 * `queryTable`, so an export always holds exactly the rows the visible
 * filters show (owner, 27 Nov 2026: every export follows the visible
 * filters), only without the paging. Pure; unit-tested.
 */

export type Params = Record<string, string | undefined>;
export type Column<R> = {
  key: string;
  label: string;
  value: (r: R, s: AdminSnapshot) => string | number | null;
  sortable?: boolean;
  numeric?: boolean;
  /** "file": only in the export (CSV), never on screen. "screen": only on screen, never in the file. Default: both. */
  only?: "file" | "screen";
};
export type Filter<R> = { key: string; label: string; options: { value: string; label: string }[]; test: (r: R, value: string, s: AdminSnapshot) => boolean };
export type TableDef<R> = {
  key: string;
  title: string;
  rows: (s: AdminSnapshot, p: Params) => R[];
  id: (r: R) => string;
  search?: (r: R, s: AdminSnapshot) => string;
  /** Pill tabs shown above the table (one filter, rendered as tabs). */
  pills?: Filter<R>;
  filters: Filter<R>[];
  columns: Column<R>[];
  defaultSort?: { key: string; dir: "asc" | "desc" };
};

export const PAGE_SIZES = [10, 20, 30] as const;

const cents = (n: number | null | undefined) => (n === null || n === undefined ? "" : (n / 100).toFixed(2));
const name = (r: RegistrationRecord) => `${r.firstName} ${r.lastName}`;
const courseLabel = (r: { courseId: RegistrationRecord["courseId"] }) => (r.courseId ? courseById(r.courseId).label : "");

/** Search terms: lower case, and phone digits on their own so "5550123" finds "+1 (214) 555-0123". */
const haystack = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" ").toLowerCase() + " " + parts.join("").replace(/\D/g, "");

export function queryTable<R>(def: TableDef<R>, s: AdminSnapshot, p: Params, { paged = true } = {}) {
  let rows = def.rows(s, p);
  const q = (p.q ?? "").trim().toLowerCase();
  if (q && def.search) {
    const digits = q.replace(/\D/g, "");
    rows = rows.filter((r) => {
      const h = def.search!(r, s);
      return h.includes(q) || (digits.length >= 4 && h.includes(digits));
    });
  }
  for (const f of [...(def.pills ? [def.pills] : []), ...def.filters]) {
    const v = p[f.key];
    if (v) rows = rows.filter((r) => f.test(r, v, s));
  }
  const sortKey = p.sort ?? def.defaultSort?.key;
  const dir = (p.dir ?? def.defaultSort?.dir ?? "asc") === "desc" ? -1 : 1;
  const col = def.columns.find((c) => c.key === sortKey && c.sortable);
  if (col) {
    rows = [...rows].sort((a, b) => {
      const x = col.value(a, s);
      const y = col.value(b, s);
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      return String(x ?? "").localeCompare(String(y ?? "")) * dir;
    });
  }
  const total = rows.length;
  const size = PAGE_SIZES.includes(Number(p.size) as 10) ? Number(p.size) : 10;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Number(p.page) || 1), pages);
  return { rows: paged ? rows.slice((page - 1) * size, page * size) : rows, total, page, pages, size, sortKey: col?.key ?? null, dir: dir === -1 ? "desc" : "asc" };
}

/** The export: the same query without paging, as header + rows of plain values. */
export function exportRows<R>(def: TableDef<R>, s: AdminSnapshot, p: Params): { header: string[]; rows: (string | number | null)[][] } {
  const { rows } = queryTable(def, s, p, { paged: false });
  const cols = def.columns.filter((c) => c.only !== "screen");
  return { header: cols.map((c) => c.label), rows: rows.map((r) => cols.map((c) => c.value(r, s))) };
}

/* ── Enrollments ──────────────────────────────────────────────────────── */

export const PROGRAM_LABEL: Record<string, string> = { monthly: "Monthly", summer_l1: "Summer L1", summer_l2: "Summer L2", weekend_new: "Weekend (new)", weekend_existing: "Weekend (existing)" };
export const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  card_pending: "Card pending",
  pending_review: "Pending review",
  enrolled: "Enrolled",
  paid: "Paid",
  contacted: "Contacted",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  expired: "Expired",
};
const openReasons = (r: RegistrationRecord) => r.reviewReasons.filter((x) => !x.resolvedAt);

export const registrationsTable: TableDef<RegistrationRecord> = {
  key: "registrations",
  title: "Enrollments",
  rows: (s, p) => s.registrations.filter((r) => (p.archived === "1" ? r.archived : !r.archived)),
  id: (r) => r.reference,
  search: (r) => haystack(r.reference, name(r), r.email, r.whatsapp, r.guardianName),
  pills: {
    key: "program",
    label: "Program",
    options: [
      { value: "monthly", label: "Monthly" },
      { value: "summer_l1", label: "Summer L1" },
      { value: "summer_l2", label: "Summer L2" },
      { value: "weekend", label: "Weekend" },
    ],
    test: (r, v) => (v === "weekend" ? r.program.startsWith("weekend") : r.program === v),
  },
  filters: [
    {
      key: "status",
      label: "Status",
      options: [...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })), { value: "needs_review", label: "Needs review" }],
      test: (r, v) => (v === "needs_review" ? openReasons(r).length > 0 : r.status === v),
    },
    {
      key: "course",
      label: "Course",
      options: [
        { value: "noorani-qaidah", label: "Noorani Qaidah" },
        { value: "quran-nazirah", label: "Quran Nazirah" },
        { value: "quran-hifz", label: "Quran Hifz" },
        { value: "quranic-arabic-level-1", label: "Quranic Arabic" },
        { value: "tarjumatul-quran", label: "Tarjumatul Quran" },
        { value: "islamic-studies", label: "Islamic Studies" },
        { value: "none", label: "Course missing" },
      ],
      test: (r, v) => (v === "none" ? !r.courseId && r.program === "monthly" : r.courseId === v),
    },
    {
      key: "fee",
      label: "Fee",
      options: [
        { value: "standard", label: "Standard" },
        { value: "help", label: "Help requested" },
        { value: "reduced", label: "Reduced (agreed fee)" },
        { value: "scholarship", label: "Full scholarship" },
        { value: "coupon", label: "Coupon" },
      ],
      test: (r, v) =>
        v === "standard"
          ? r.agreedFeeCents === null && !r.couponCode && !r.helpRequest
          : v === "help"
            ? Boolean(r.helpRequest)
            : v === "reduced"
              ? r.agreedFeeCents !== null && r.agreedFeeCents > 0
              : v === "scholarship"
                ? r.agreedFeeCents === 0
                : Boolean(r.couponCode),
    },
    {
      key: "since",
      label: "Created",
      options: [
        { value: "7", label: "Last 7 days" },
        { value: "30", label: "Last 30 days" },
        { value: "90", label: "Last 90 days" },
      ],
      test: (r, v, s) => r.createdAt >= new Date(new Date(s.now).getTime() - Number(v) * 86_400_000).toISOString(),
    },
  ],
  /*
   * On screen: the 15 working columns. In the file: the live Program list export's columns (class-iqu-admin.php
   * handle_export_csv, 3.7.22; parity audit gap 23), in its order and with its names, wherever this record holds the
   * value, then the new site's own (agreed fee and fund, fee preference, open review reasons). Live columns the record
   * does not carry (Declaration Signed, Memorized, Device, WA Updates, Fee Pref (legacy), Enrollment Level, Guardian
   * Contact, Guardian WhatsApp, WA Group, Transaction ID) are left out rather than exported empty.
   */
  columns: [
    { key: "ref", label: "Ref", value: (r) => r.reference, sortable: true, only: "screen" },
    { key: "student", label: "Student", value: (r) => name(r), sortable: true, only: "screen" },
    { key: "id", label: "ID", value: (r) => r.reference, only: "file" },
    { key: "formType", label: "Form Type", value: (r) => r.program, only: "file" },
    { key: "first", label: "First Name", value: (r) => r.firstName, only: "file" },
    { key: "last", label: "Last Name", value: (r) => r.lastName, only: "file" },
    { key: "emailFile", label: "Email", value: (r) => r.email, only: "file" },
    { key: "age", label: "Age", value: (r) => r.age, sortable: true, numeric: true },
    { key: "dob", label: "Date of Birth", value: (r) => r.dob ?? "", only: "file" },
    { key: "origin", label: "Country Origin", value: (r) => r.countryOrigin ?? "", only: "file" },
    { key: "residence", label: "Country Residence", value: (r) => r.countryRes, only: "file" },
    { key: "quranLevel", label: "Quran Level", value: (r) => r.quranLevel ?? "", only: "file" },
    { key: "program", label: "Program", value: (r) => PROGRAM_LABEL[r.program], only: "screen" },
    { key: "course", label: "Course", value: (r) => courseLabel(r) || (r.program === "monthly" ? "Course missing" : ""), sortable: true },
    { key: "days", label: "Days/Week", value: (r) => r.daysPerWeek, numeric: true },
    { key: "rate", label: "Rate/Class (USD)", value: (r) => { const full = fullFeeCents(r); return full === null || !r.daysPerWeek ? "" : cents(Math.round(full / (r.daysPerWeek * 4))); }, numeric: true, only: "file" },
    { key: "regular", label: "Regular Tuition (USD)", value: (r) => cents(fullFeeCents(r)), numeric: true, only: "file" },
    { key: "coupon", label: "Coupon Code", value: (r) => r.couponCode ?? "", only: "file" },
    { key: "discount", label: "Discount Amount (USD)", value: (r) => { const full = fullFeeCents(r); return full === null || r.agreedFeeCents === null ? "" : cents(Math.max(0, full - r.agreedFeeCents)); }, numeric: true, only: "file" },
    { key: "special", label: "Special Discount", value: (r, s) => (s.ledger.some((l) => l.reference === r.reference && l.reason === "special_plan") ? "Yes" : "No"), only: "file" },
    { key: "preferredDays", label: "Preferred Days", value: (r) => r.preferredDays.join(", "), only: "file" },
    { key: "timeSlot", label: "Time Slot", value: (r) => (r.window ? `${r.window.from}–${r.window.to} (${r.window.zone})` : ""), only: "file" },
    { key: "schedule", label: "Schedule preference", value: (r) => (r.window ? `${r.preferredDays.map((d) => d.slice(0, 3)).join(" ")} ${r.window.from}–${r.window.to} (${r.window.zone})` : ""), only: "screen" },
    { key: "session", label: "Session Duration (min)", value: (r) => r.sessionMinutes ?? "", numeric: true, only: "file" },
    { key: "languages", label: "Languages", value: (r) => r.languages.join(", "), only: "file" },
    { key: "whatsappFile", label: "WhatsApp", value: (r) => r.whatsapp, only: "file" },
    { key: "teacherPref", label: "Teacher Pref", value: (r) => r.teacherPref ?? "", only: "file" },
    { key: "referral", label: "Referral", value: (r) => r.referral ?? "", only: "file" },
    { key: "helpNote", label: "Free Request Note", value: (r) => r.helpRequest?.note ?? "", only: "file" },
    { key: "guardian", label: "Guardian", value: (r) => r.guardianName ?? "", only: "file" },
    { key: "admission", label: "Admission Fee", value: (r) => r.summer?.admission ?? "", only: "file" },
    { key: "method", label: "Payment Method", value: (r) => r.summer?.method ?? "", only: "file" },
    { key: "fee", label: "Monthly fee (USD)", value: (r) => cents(r.agreedFeeCents ?? fullFeeCents(r)), numeric: true, only: "screen" },
    { key: "due", label: "Amount Due (USD)", value: (r) => (r.summer ? cents(r.summer.feeCents) : cents(r.agreedFeeCents ?? fullFeeCents(r))), numeric: true, only: "file" },
    { key: "payStatus", label: "Payment Status", value: (r) => r.summer?.paymentStatus ?? "", only: "file" },
    { key: "help", label: "Fee preference", value: (r) => (r.agreedFeeCents === 0 ? "Full scholarship" : r.agreedFeeCents !== null ? `Agreed fee (${r.agreedFeeFund ?? "no fund"})` : r.helpRequest ? `Help asked: ${r.helpRequest.level === "full" ? "full" : `${r.helpRequest.level}%`}` : r.couponCode ? "Coupon" : "Standard") },
    { key: "status", label: "Status", value: (r) => STATUS_LABEL[r.status], sortable: true },
    { key: "review", label: "Open review reasons", value: (r) => openReasons(r).map((x) => x.reason).join(", ") },
    { key: "email", label: "Email", value: (r) => r.email, only: "screen" },
    { key: "whatsapp", label: "WhatsApp", value: (r) => r.whatsapp, only: "screen" },
    { key: "created", label: "Registered At (UTC)", value: (r) => r.createdAt.slice(0, 16).replace("T", " "), sortable: true },
    { key: "via", label: "Created Via", value: (r) => ({ public: "website", admin: "admin", import: "import" })[r.createdVia] },
    { key: "agreed", label: "Agreed fee (USD)", value: (r) => cents(r.agreedFeeCents), numeric: true, only: "file" },
    { key: "fund", label: "Fund", value: (r) => r.agreedFeeFund ?? "", only: "file" },
  ],
  defaultSort: { key: "created", dir: "desc" },
};

/* ── Review queue ─────────────────────────────────────────────────────── */

export type ReviewRow = { r: RegistrationRecord; reason: RegistrationRecord["reviewReasons"][number] };
export const reviewTable: TableDef<ReviewRow> = {
  key: "review",
  title: "Review queue",
  rows: (s) => s.registrations.flatMap((r) => r.reviewReasons.filter((x) => !x.resolvedAt).map((reason) => ({ r, reason }))),
  id: (x) => x.reason.id,
  search: (x) => haystack(x.r.reference, name(x.r), x.reason.reason),
  filters: [
    {
      key: "reason",
      label: "Reason",
      options: ["location", "help", "aid_request", "existing_student", "existing_unknown", "sibling", "payment_setup", "card_country", "amount", "coupon_used_up"].map((v) => ({ value: v, label: v.replace(/_/g, " ") })),
      test: (x, v) => x.reason.reason === v,
    },
  ],
  columns: [
    { key: "opened", label: "Opened (UTC)", value: (x) => x.reason.openedAt.slice(0, 16).replace("T", " "), sortable: true },
    { key: "ref", label: "Ref", value: (x) => x.r.reference, sortable: true },
    { key: "student", label: "Student", value: (x) => name(x.r) },
    { key: "reason", label: "Reason", value: (x) => `${x.reason.reason.replace(/_/g, " ")}${x.reason.detail ? ` (${x.reason.detail})` : ""}`, sortable: true },
    { key: "status", label: "Enrollment status", value: (x) => STATUS_LABEL[x.r.status] },
  ],
  defaultSort: { key: "opened", dir: "asc" },
};

/* ── Student billing ──────────────────────────────────────────────────── */

export type BillingRow = { r: RegistrationRecord; b: BillingAccount | undefined };
export const BILLING_PILL: Record<string, string> = {
  not_set_up: "Not set up",
  needs_course: "Needs course",
  link_sent: "Link sent",
  active: "Active",
  problem: "Payment problem",
  not_billed: "Not billed",
};
export function billingPill(x: BillingRow): keyof typeof BILLING_PILL {
  if (!x.r.courseId) return "needs_course";
  if (x.r.agreedFeeCents === 0 || x.r.leftAt) return "not_billed";
  if (!x.b || x.b.status === "not_sent") return "not_set_up";
  if (["past_due", "unpaid", "review", "bank_verification"].includes(x.b.status)) return "problem";
  if (x.b.status === "link_sent") return "link_sent";
  if (["canceled", "ending", "paused"].includes(x.b.status)) return "not_billed";
  return "active";
}
export const billingTable: TableDef<BillingRow> = {
  key: "billing",
  title: "Student billing",
  rows: (s) => s.registrations.filter((r) => r.program === "monthly" && !r.archived).map((r) => ({ r, b: billingOf(s, r.familyId) })),
  id: (x) => x.r.reference,
  search: (x, s) => haystack(x.r.reference, name(x.r), x.r.email, x.r.whatsapp, x.r.guardianName, s.families.find((f) => f.id === x.r.familyId)?.guardianName),
  pills: { key: "pill", label: "Billing", options: Object.entries(BILLING_PILL).map(([value, label]) => ({ value, label })), test: (x, v) => billingPill(x) === v },
  filters: [],
  columns: [
    { key: "ref", label: "IQU no", value: (x) => x.r.reference, sortable: true },
    { key: "student", label: "Student", value: (x) => name(x.r), sortable: true },
    { key: "guardian", label: "Guardian", value: (x) => x.r.guardianName ?? "" },
    { key: "email", label: "Email", value: (x) => x.r.email },
    { key: "whatsapp", label: "WhatsApp", value: (x) => x.r.whatsapp },
    { key: "course", label: "Course", value: (x) => courseLabel(x.r) },
    { key: "days", label: "Days", value: (x) => x.r.daysPerWeek, numeric: true },
    { key: "regular", label: "Regular fee (USD)", value: (x) => cents(fullFeeCents(x.r)), numeric: true },
    { key: "discount", label: "Discount (USD)", value: (x) => cents(x.r.agreedFeeCents === null ? 0 : Math.max(0, (fullFeeCents(x.r) ?? 0) - x.r.agreedFeeCents)), numeric: true },
    { key: "label", label: "Discount label", value: (x) => (x.r.agreedFeeCents === 0 ? "Full scholarship" : x.r.agreedFeeCents !== null ? `Agreed fee (${x.r.agreedFeeFund ?? "no fund"})` : x.r.couponCode ? "Coupon" : "") },
    { key: "monthly", label: "Monthly fee (USD)", value: (x) => cents(x.r.agreedFeeCents ?? fullFeeCents(x.r)), sortable: true, numeric: true },
    { key: "billing", label: "Billing status", value: (x) => BILLING_PILL[billingPill(x)], sortable: true },
    { key: "detail", label: "Billing detail", value: (x) => x.b?.status.replace(/_/g, " ") ?? "no billing account" },
    { key: "first", label: "First charge", value: (x) => x.b?.nextChargeOn ?? "" },
    { key: "via", label: "Added via", value: (x) => x.r.createdVia },
  ],
  defaultSort: { key: "student", dir: "asc" },
};

/* ── Coupons ──────────────────────────────────────────────────────────── */

export function couponState(c: Coupon, anchor: string): "active" | "used_up" | "expired" | "disabled" {
  if (c.status === "disabled") return "disabled";
  if (c.expiresOn < anchor) return "expired";
  if (c.maxUses > 0 && c.used >= c.maxUses) return "used_up";
  return "active";
}
export const DISCOUNT_KINDS = [
  { key: "full", label: "Full scholarship" },
  { key: "percent", label: "Percentage coupon" },
  { key: "fixed", label: "Fixed amount coupon" },
  { key: "admin", label: "Agreed reduction" },
  { key: "special", label: "Special discount" },
] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number]["key"];

/**
 * Total discount given, all time, split five ways as the live Coupon List (IQU_Discount_Ledger::breakdown): from the
 * same ledger rows as the Zakat and Special cards. A coupon row goes by its coupon's type; an agreed fee of $0 is a
 * full scholarship, any other agreed or admin reduction is an agreed reduction; the special plan is its own row.
 */
export function discountBreakdown(s: AdminSnapshot): { total: number; rows: { key: DiscountKind; label: string; cents: number; students: number }[] } {
  const byRef = new Map(s.registrations.map((r) => [r.reference, r]));
  const kindOf = (l: AdminSnapshot["ledger"][number]): DiscountKind => {
    const r = byRef.get(l.reference);
    if (l.reason === "special_plan") return "special";
    if (l.reason === "coupon") return s.coupons.find((c) => c.code === r?.couponCode)?.type === "fixed" ? "fixed" : "percent";
    return r?.agreedFeeCents === 0 ? "full" : "admin";
  };
  const rows = DISCOUNT_KINDS.map((k) => {
    const mine = s.ledger.filter((l) => kindOf(l) === k.key);
    return { key: k.key, label: k.label, cents: mine.reduce((n, l) => n + l.amountCents, 0), students: new Set(mine.map((l) => l.reference)).size };
  });
  return { total: rows.reduce((n, r) => n + r.cents, 0), rows };
}

/** Discount given through a coupon: the ledger's coupon rows of the students who used it. */
export function couponTotalCents(c: Coupon, s: AdminSnapshot): number {
  const refs = new Set(s.registrations.filter((r) => r.couponCode === c.code).map((r) => r.reference));
  return s.ledger.filter((l) => l.reason === "coupon" && refs.has(l.reference)).reduce((n, l) => n + l.amountCents, 0);
}

export const couponsTable: TableDef<Coupon> = {
  key: "coupons",
  title: "Coupons",
  rows: (s) => s.coupons,
  id: (c) => c.code,
  search: (c) => haystack(c.code, c.occasion),
  pills: {
    key: "state",
    label: "State",
    options: [
      { value: "active", label: "Active" },
      { value: "used_up", label: "Used up" },
      { value: "expired", label: "Expired" },
      { value: "disabled", label: "Disabled" },
    ],
    test: (c, v, s) => couponState(c, s.anchor) === v,
  },
  filters: [
    {
      key: "course",
      label: "Course",
      options: [
        { value: "ALL", label: "All courses" },
        { value: "qaidah", label: "Qaidah / Nazirah" },
        { value: "hifz", label: "Quran Hifz" },
        { value: "arabic", label: "Quranic Arabic" },
        { value: "tarjumatul_quran", label: "Tarjumatul Quran" },
        { value: "islamic_studies", label: "Islamic Studies" },
      ],
      test: (c, v) => c.courseKey === v,
    },
  ],
  columns: [
    { key: "code", label: "Code", value: (c) => c.code, sortable: true },
    { key: "occasion", label: "Occasion", value: (c) => c.occasion, sortable: true },
    { key: "course", label: "Course", value: (c) => c.courseKey },
    { key: "discount", label: "Discount", value: (c) => (c.type === "percent" ? `${c.value}%` : `$${(c.value / 100).toFixed(2)}`) },
    { key: "expires", label: "Expires", value: (c) => c.expiresOn, sortable: true },
    { key: "uses", label: "Uses", value: (c) => `${c.used}/${c.maxUses || "∞"}` },
    { key: "state", label: "Status", value: (c, s) => couponState(c, s.anchor).replace("_", " ") },
    { key: "total", label: "Total discount (USD)", value: (c, s) => cents(couponTotalCents(c, s)), sortable: true, numeric: true },
  ],
  defaultSort: { key: "expires", dir: "desc" },
};

/* ── Donations (read only) ────────────────────────────────────────────── */

export const donationsTable: TableDef<Donation> = {
  key: "donations",
  title: "Donations",
  rows: (s) => s.donations,
  id: (d) => d.id,
  search: (d) => haystack(d.id, d.donor, d.email, d.org, d.tribute),
  filters: [
    { key: "status", label: "Status", options: ["succeeded", "refunded", "partial", "disputed", "pending", "failed"].map((v) => ({ value: v, label: v })), test: (d, v) => d.status === v },
    { key: "campaign", label: "Campaign", options: ["General donation", "Zakat fund", "Scholarship fund", "Ramadan 2026"].map((v) => ({ value: v, label: v })), test: (d, v) => d.campaign === v },
    { key: "type", label: "Type", options: [{ value: "recurring", label: "Recurring" }, { value: "one_time", label: "One-time" }], test: (d, v) => (v === "recurring" ? d.recurring !== null : d.recurring === null) },
    { key: "since", label: "Date", options: [{ value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }, { value: "365", label: "Last 12 months" }], test: (d, v, s) => d.at >= new Date(new Date(s.now).getTime() - Number(v) * 86_400_000).toISOString() },
  ],
  columns: [
    { key: "date", label: "Date (UTC)", value: (d) => d.at.slice(0, 16).replace("T", " "), sortable: true },
    { key: "donor", label: "Donor", value: (d) => d.donor, sortable: true },
    { key: "email", label: "Email", value: (d) => d.email },
    { key: "amount", label: "Net (USD)", value: (d) => cents(d.amountCents - d.refundedCents), sortable: true, numeric: true },
    { key: "refunded", label: "Refunded (USD)", value: (d) => cents(d.refundedCents), numeric: true },
    { key: "campaign", label: "Campaign / fund", value: (d) => d.campaign },
    { key: "method", label: "Method", value: (d) => d.method.replace("_", " ") },
    { key: "type", label: "Type", value: (d) => d.recurring ?? "one-time" },
    { key: "status", label: "Status", value: (d) => d.status, sortable: true },
  ],
  defaultSort: { key: "date", dir: "desc" },
};

/* ── Waitlist, applications, audit ────────────────────────────────────── */

export const waitlistTable: TableDef<WaitlistEntry> = {
  key: "waitlist",
  title: "Waitlist",
  rows: (s) => s.waitlist,
  id: (w) => w.id,
  search: (w) => haystack(w.name, w.email),
  filters: [
    { key: "country", label: "Country", options: [["GB", "United Kingdom"], ["AU", "Australia"], ["AE", "United Arab Emirates"], ["PK", "Pakistan"], ["MY", "Malaysia"]].map(([value, label]) => ({ value, label })), test: (w, v) => w.country === v },
    { key: "program", label: "Program", options: ["monthly", "weekend", "summer"].map((v) => ({ value: v, label: v })), test: (w, v) => w.program === v },
    { key: "since", label: "Joined", options: [{ value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }], test: (w, v, s) => w.joinedAt >= new Date(new Date(s.now).getTime() - Number(v) * 86_400_000).toISOString() },
  ],
  columns: [
    { key: "name", label: "Name", value: (w) => w.name, sortable: true },
    { key: "email", label: "Email", value: (w) => w.email },
    { key: "country", label: "Country", value: (w) => `${w.countryName} (${w.country})` },
    { key: "program", label: "Program", value: (w) => w.program },
    { key: "source", label: "Source", value: (w) => w.source },
    { key: "joined", label: "Joined (UTC)", value: (w) => w.joinedAt.slice(0, 16).replace("T", " "), sortable: true },
  ],
  defaultSort: { key: "joined", dir: "desc" },
};

export const applicationsTable: TableDef<TeacherApplication> = {
  key: "applications",
  title: "Teacher applications",
  rows: (s) => s.applications,
  id: (a) => a.id,
  search: (a) => haystack(a.name, a.email, a.courses.join(" ")),
  pills: { key: "status", label: "Status", options: [{ value: "new", label: "New" }, { value: "contacted", label: "Contacted" }, { value: "closed", label: "Closed" }], test: (a, v) => a.status === v },
  filters: [{ key: "gender", label: "Gender", options: [{ value: "male", label: "Male" }, { value: "female", label: "Female" }], test: (a, v) => a.gender === v }],
  columns: [
    { key: "name", label: "Name", value: (a) => a.name, sortable: true },
    { key: "courses", label: "Courses", value: (a) => a.courses.join(", ") },
    { key: "languages", label: "Languages", value: (a) => a.languages.join(", ") },
    { key: "country", label: "Country", value: (a) => a.country },
    { key: "gender", label: "Gender", value: (a) => a.gender },
    { key: "submitted", label: "Submitted (UTC)", value: (a) => a.submittedAt.slice(0, 16).replace("T", " "), sortable: true },
    { key: "status", label: "Status", value: (a) => a.status, sortable: true },
  ],
  defaultSort: { key: "submitted", dir: "desc" },
};

/** Plain words for each logged action (the op kinds of src/lib/admin/ops.ts, plus the seeded history's). */
export const ACTION_LABEL: Record<string, string> = {
  "reg.status": "Status changed",
  "reg.note": "Admin note",
  "reg.resolve": "Review reason resolved",
  "reg.existing": "Existing student changed",
  "reg.course": "Course changed",
  "reg.agreedFee": "Agreed fee",
  "reg.fund": "Fund changed (new months only)",
  "reg.coupon": "Coupon",
  "reg.family": "Added to family billing",
  "reg.archive": "Archived / restored",
  "reg.delete": "Deleted",
  "reg.class": "Class set up",
  "fam.link": "Payment link sent",
  "fam.bulkEmail": "Email sent to selected",
  "fam.reset": "Payment link reset",
  "fam.sync": "Synced from Stripe",
  "fam.billing": "Billing changed",
  "fam.left": "Marked as left",
  "fam.return": "Returned to billing",
  "fam.waive": "Month waived",
  "fam.refund": "Refund",
  "fam.reviewed": "Billing alert reviewed",
  "billing.create": "Billing created",
  "coupon.create": "Coupon created",
  "coupon.toggle": "Coupon enabled / disabled",
  "coupon.delete": "Coupon deleted",
  "ledger.backfill": "Ledger rows added",
  scholarship: "Help with fees decided",
  "app.status": "Application status",
  "student.add": "Existing student added",
  import: "Students imported",
  "teacher.zoom": "Zoom account linked",
  "feedback.note": "Feedback note",
  "message.reply": "Replied to a parent",
  settings: "Settings changed",
  "donations.sync": "Donations synced",
  "flag.resolve": "Flag decided",
  status: "Status changed",
  agreed_fee: "Agreed fee",
  send_link: "Payment link sent",
  coupon_create: "Coupon created",
};

export const auditTable: TableDef<AuditEntry> = {
  key: "audit",
  title: "Audit log",
  rows: (s) => s.audit,
  id: (a) => a.id,
  search: (a) => haystack(a.actor, a.action, a.entity, a.entityId, a.reason),
  filters: [
    { key: "entity", label: "What", options: ["registration", "family", "payment", "coupon", "ledger", "settings", "application", "teacher", "flag", "message", "import", "donations", "feedback"].map((v) => ({ value: v, label: v })), test: (a, v) => a.entity === v },
    { key: "money", label: "Money", options: [{ value: "1", label: "Money actions only" }], test: (a) => a.amountCents !== null || /fee|fund|refund|waive|coupon|billing|scholarship|existing|course|family|left|student.add/i.test(a.action) },
  ],
  columns: [
    { key: "at", label: "When (UTC)", value: (a) => a.at.slice(0, 16).replace("T", " "), sortable: true },
    { key: "actor", label: "Who", value: (a) => a.actor, sortable: true },
    { key: "action", label: "Action", value: (a) => ACTION_LABEL[a.action] ?? a.action, sortable: true },
    { key: "entity", label: "What", value: (a) => `${a.entity} ${a.entityId}` },
    { key: "amount", label: "Amount (USD)", value: (a) => cents(a.amountCents), numeric: true },
    { key: "reason", label: "Reason", value: (a) => a.reason ?? "" },
    { key: "change", label: "Change", value: (a) => [a.before, a.after].filter(Boolean).join(" → ") },
  ],
  defaultSort: { key: "at", dir: "desc" },
};

/* ── Payments (all families) ──────────────────────────────────────────── */

export type PaymentRow = { b: BillingAccount; p: BillingAccount["payments"][number]; family: string };
export const paymentsTable: TableDef<PaymentRow> = {
  key: "payments",
  title: "Payments",
  rows: (s, p) => s.billing.flatMap((b) => b.payments.map((pay) => ({ b, p: pay, family: s.families.find((f) => f.id === b.familyId)?.guardianName ?? b.familyId }))).filter((x) => !p.month || x.p.month === p.month),
  id: (x) => x.p.id,
  search: (x) => haystack(x.family),
  filters: [{ key: "status", label: "Status", options: ["paid", "failed", "refunded"].map((v) => ({ value: v, label: v })), test: (x, v) => x.p.status === v }],
  columns: [
    { key: "date", label: "Date", value: (x) => x.p.on, sortable: true },
    { key: "family", label: "Family", value: (x) => x.family, sortable: true },
    { key: "month", label: "Tuition month", value: (x) => x.p.month, sortable: true },
    { key: "amount", label: "Amount (USD)", value: (x) => cents(x.p.amountCents), sortable: true, numeric: true },
    { key: "refunded", label: "Refunded (USD)", value: (x) => cents(x.p.refundedCents ?? 0), numeric: true },
    { key: "method", label: "Method", value: (x) => (x.b.method ? `${x.b.method.brand} ${x.b.method.last4}` : "") },
    { key: "status", label: "Status", value: (x) => x.p.status, sortable: true },
    { key: "attempts", label: "Attempts", value: (x) => x.p.attempts, numeric: true },
  ],
  defaultSort: { key: "date", dir: "desc" },
};

/* ── Discount students (everyone with a reduction) ────────────────────── */

export const discountStudentsTable: TableDef<RegistrationRecord> = {
  key: "discount-students",
  title: "Zakat and Special: students",
  rows: (s) => s.registrations.filter((r) => r.agreedFeeCents !== null || r.couponCode),
  id: (r) => r.reference,
  search: (r) => haystack(r.reference, name(r), r.guardianName, r.whatsapp),
  filters: [
    { key: "fund", label: "Fund", options: [{ value: "zakat", label: "Zakat" }, { value: "special", label: "Special" }, { value: "none", label: "No fund" }], test: (r, v) => (v === "none" ? !r.agreedFeeFund && !r.couponCode : r.agreedFeeFund === v) },
    { key: "kind", label: "Kind", options: [{ value: "scholarship", label: "Full scholarship" }, { value: "agreed", label: "Agreed fee" }, { value: "coupon", label: "Coupon" }], test: (r, v) => (v === "scholarship" ? r.agreedFeeCents === 0 : v === "agreed" ? (r.agreedFeeCents ?? 0) > 0 : Boolean(r.couponCode)) },
    { key: "state", label: "Status", options: [{ value: "active", label: "Active" }, { value: "ended", label: "Billing ended" }, { value: "archived", label: "Archived" }], test: (r, v, s) => (v === "archived" ? r.archived : v === "ended" ? !r.archived && !billingRuns(billingOf(s, r.familyId)) : !r.archived && billingRuns(billingOf(s, r.familyId))) },
  ],
  columns: [
    { key: "ref", label: "IQU no", value: (r) => r.reference, sortable: true },
    { key: "student", label: "Student", value: (r) => name(r), sortable: true },
    { key: "guardian", label: "Guardian", value: (r) => r.guardianName ?? "" },
    { key: "course", label: "Course", value: (r) => courseLabel(r) },
    { key: "kind", label: "Discount", value: (r) => (r.agreedFeeCents === 0 ? "Full scholarship" : r.agreedFeeCents !== null ? "Agreed fee" : "Coupon") },
    { key: "fund", label: "Fund", value: (r) => r.agreedFeeFund ?? (r.couponCode ? "zakat" : "none") },
    { key: "monthly", label: "Monthly (USD)", value: (r) => cents(r.agreedFeeCents ?? fullFeeCents(r)), numeric: true },
    { key: "total", label: "Total given (USD)", value: (r, s) => cents(s.ledger.filter((l) => l.reference === r.reference).reduce((sum, l) => sum + l.amountCents, 0)), sortable: true, numeric: true },
  ],
  defaultSort: { key: "student", dir: "asc" },
};

export const TABLES = {
  registrations: registrationsTable,
  review: reviewTable,
  billing: billingTable,
  coupons: couponsTable,
  donations: donationsTable,
  waitlist: waitlistTable,
  applications: applicationsTable,
  audit: auditTable,
  payments: paymentsTable,
  "discount-students": discountStudentsTable,
} as const;
export type TableKey = keyof typeof TABLES;

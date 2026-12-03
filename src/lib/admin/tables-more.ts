import { courseById } from "../../content/pricing.ts";
import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import type { BillingAccount } from "../../data/contracts/billing.ts";
import { billingTable, type BillingRow, type Filter, type Params, type TableDef } from "./tables.ts";

/*
 * More admin lists (portal Batch 2): students, the student and teacher
 * reports over a period, and the billing reports' reconciliation and
 * not-set-up datasets. Same contract as ./tables.ts: one definition for the
 * page and its export.
 */

const cents = (n: number) => (n / 100).toFixed(2);
const haystack = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" ").toLowerCase();

/** Present (and partial) share of counted classes; classes the student could not attend (not held, teacher no-show) are left out. */
export function attendancePercent(s: AdminSnapshot, which: (x: AdminSnapshot["sessions"][number]) => boolean): number | string {
  const ended = s.sessions.filter((x) => which(x) && x.state === "ended" && x.status !== "class-not-held" && x.status !== "teacher-no-show");
  if (!ended.length) return "";
  return Math.round((ended.filter((x) => x.status === "present" || x.status === "partial").length / ended.length) * 100);
}

/* ── Students ─────────────────────────────────────────────────────────── */

export type StudentRow = AdminSnapshot["students"][number];
export const studentsTable: TableDef<StudentRow> = {
  key: "students",
  title: "Students",
  rows: (s) => s.students,
  id: (x) => x.id,
  search: (x, s) => haystack(`${x.firstName} ${x.lastName}`, s.families.find((f) => f.id === x.familyId)?.guardianName),
  pills: {
    key: "status",
    label: "Status",
    options: [
      { value: "active", label: "Active" },
      { value: "left", label: "Left" },
      { value: "archived", label: "Archived" },
    ],
    test: (x, v) => x.status === v,
  },
  filters: [
    { key: "program", label: "Program", options: [{ value: "monthly", label: "Monthly" }, { value: "weekend", label: "Weekend" }], test: (x, v) => x.program === v },
  ],
  columns: [
    { key: "name", label: "Name", value: (x) => `${x.firstName} ${x.lastName}`, sortable: true },
    { key: "age", label: "Age", value: (x) => x.age, sortable: true, numeric: true },
    { key: "course", label: "Course", value: (x) => (x.courseId ? courseById(x.courseId).label : (x.group ?? "")) },
    { key: "teacher", label: "Teacher", value: (x, s) => s.teachers.find((t) => t.id === x.teacherId)?.name ?? "", sortable: true },
    { key: "attendance", label: "Attendance % (35 days)", value: (x, s) => attendancePercent(s, (y) => y.studentId === x.id), sortable: true, numeric: true },
    { key: "family", label: "Family", value: (x, s) => s.families.find((f) => f.id === x.familyId)?.guardianName ?? "" },
    { key: "status", label: "Status", value: (x) => x.status },
  ],
  defaultSort: { key: "name", dir: "asc" },
};

/* ── Reports over a period ────────────────────────────────────────────── */

export function rangeOf(s: AdminSnapshot, p: Params): { from: string; to: string; label: string } {
  const today = s.anchor;
  const shift = (ymd: string, d: number) => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10) + d)).toISOString().slice(0, 10);
  if (p.range === "week") return { from: shift(today, -6), to: today, label: "the last 7 days" };
  if (p.range === "custom" && /^\d{4}-\d{2}-\d{2}$/.test(p.from ?? "") && /^\d{4}-\d{2}-\d{2}$/.test(p.to ?? "")) return { from: p.from!, to: p.to!, label: `${p.from} to ${p.to}` };
  return { from: `${today.slice(0, 7)}-01`, to: today, label: "this month" };
}

export type ReportRow = {
  id: string;
  name: string;
  classes: number;
  attended: number;
  missed: number;
  minutes: number;
  percent: number | string;
  noShows: number;
  overlapPercent: number | string;
  /** Weeks a parent answered "something was wrong" that include this row's classes (W-ADM-10.1). */
  disputes: number;
};

function report(s: AdminSnapshot, p: Params, by: "studentId" | "teacherId", nameOf: (id: string) => string): ReportRow[] {
  const r = rangeOf(s, p);
  const ended = s.sessions.filter((x) => x.state === "ended" && x.startsAt.slice(0, 10) >= r.from && x.startsAt.slice(0, 10) <= r.to);
  // Parent disputes (spec §7D.6; parity audit, 3 Dec 2026): a weekly confirmation answered "not right", in the period.
  const sessionOwner = new Map(s.sessions.map((x) => [x.id, x[by]]));
  const disputed = s.confirmations.filter((c) => c.answer && !c.answer.ok && c.to >= r.from && c.from <= r.to);
  const disputesOf = (id: string) => disputed.filter((c) => c.classes.some((k) => k.sessions.some((x) => sessionOwner.get(x.id) === id))).length;
  return [...new Set(ended.map((x) => x[by]))].map((id) => {
    const mine = ended.filter((x) => x[by] === id);
    const attended = mine.filter((x) => x.status === "present" || x.status === "partial" || x.status === "technical-issue").length;
    const counted = mine.filter((x) => x.status !== "class-not-held" && x.status !== "teacher-no-show").length;
    const minutes = mine.reduce((sum, x) => sum + (x.overlapMinutes ?? 0), 0);
    const scheduled = mine.reduce((sum, x) => sum + x.minutes, 0);
    return {
      id,
      name: nameOf(id),
      classes: mine.length,
      attended,
      missed: mine.filter((x) => x.status === "student-absent").length,
      minutes,
      percent: counted ? Math.round((attended / counted) * 100) : "",
      noShows: mine.filter((x) => x.status === "teacher-no-show").length,
      overlapPercent: scheduled ? Math.round((minutes / scheduled) * 100) : "",
      disputes: disputesOf(id),
    };
  });
}

const RANGE: Filter<ReportRow> = {
  key: "range",
  label: "Period",
  options: [
    { value: "month", label: "This month" },
    { value: "week", label: "Last 7 days" },
    { value: "custom", label: "Custom dates" },
  ],
  test: () => true, // the period is applied when the rows are built
};

export const studentReportTable: TableDef<ReportRow> = {
  key: "report-students",
  title: "Student report",
  rows: (s, p) =>
    report(s, p, "studentId", (id) => {
      const x = s.students.find((y) => y.id === id);
      return x ? `${x.firstName} ${x.lastName}` : id;
    }),
  id: (x) => x.id,
  search: (x) => haystack(x.name),
  filters: [RANGE],
  columns: [
    { key: "name", label: "Student", value: (x) => x.name, sortable: true },
    { key: "classes", label: "Classes", value: (x) => x.classes, sortable: true, numeric: true },
    { key: "attended", label: "Attended", value: (x) => x.attended, sortable: true, numeric: true },
    { key: "missed", label: "Missed", value: (x) => x.missed, sortable: true, numeric: true },
    { key: "minutes", label: "Verified minutes", value: (x) => x.minutes, sortable: true, numeric: true },
    { key: "percent", label: "Attendance %", value: (x) => x.percent, sortable: true, numeric: true },
  ],
  defaultSort: { key: "name", dir: "asc" },
};

export const teacherReportTable: TableDef<ReportRow> = {
  key: "report-teachers",
  title: "Teacher report",
  rows: (s, p) => report(s, p, "teacherId", (id) => s.teachers.find((t) => t.id === id)?.name ?? id),
  id: (x) => x.id,
  search: (x) => haystack(x.name),
  filters: [RANGE],
  columns: [
    { key: "name", label: "Teacher", value: (x) => x.name, sortable: true },
    { key: "minutes", label: "Verified minutes", value: (x) => x.minutes, sortable: true, numeric: true },
    { key: "classes", label: "Classes", value: (x) => x.classes, sortable: true, numeric: true },
    { key: "noShows", label: "No-shows", value: (x) => x.noShows, sortable: true, numeric: true },
    { key: "overlap", label: "Average overlap %", value: (x) => x.overlapPercent, sortable: true, numeric: true },
    { key: "disputes", label: "Parent disputes", value: (x) => x.disputes, sortable: true, numeric: true },
  ],
  defaultSort: { key: "minutes", dir: "desc" },
};

/* ── Billing reports ──────────────────────────────────────────────────── */

/** The reports' Students dataset: Student billing without the students who left (live 3.7.9: Left leaves billing exports). */
export const billingReportTable: TableDef<BillingRow> = {
  ...billingTable,
  key: "billing-report",
  title: "Billing report: students",
  rows: (s, p) => billingTable.rows(s, p).filter((x) => !x.r.leftAt),
};

export type ReconRow = { b: BillingAccount; family: string; expected: number; paid: number; invoice: string };

const INVOICE_LABEL: Record<string, string> = { paid: "Paid", failed: "Failed", open: "Open", refunded: "Refunded" };
/** Live: the families whose next charge falls in the month, before Stripe has invoiced it. */
const DUE_STATUSES = new Set(["free_month", "waiting_first_charge", "active"]);

/**
 * Per family for one tuition month (live ds_reconciliation, 3.7.14): expected = what was invoiced for the month,
 * without refunded invoices (a waived month is never expected), or the monthly amount when the charge is due that
 * month but not invoiced yet ("Due, no invoice yet"). Paid = paid invoices less refunds. Most owed first.
 */
export function reconciliationRows(s: AdminSnapshot, month: string): ReconRow[] {
  const family = (b: BillingAccount) => s.families.find((f) => f.id === b.familyId)?.guardianName ?? b.familyId;
  const rows: ReconRow[] = [];
  for (const b of s.billing) {
    const inv = b.payments.filter((x) => x.month === month);
    if (inv.length) {
      rows.push({
        b,
        family: family(b),
        expected: inv.filter((x) => x.status !== "refunded").reduce((n, x) => n + x.amountCents, 0),
        paid: inv.filter((x) => x.status === "paid").reduce((n, x) => n + x.amountCents - (x.refundedCents ?? 0), 0),
        invoice: [...new Set(inv.map((x) => INVOICE_LABEL[x.status] ?? x.status))].join(", "),
      });
    } else if (DUE_STATUSES.has(b.status) && b.nextChargeOn?.slice(0, 7) === month && b.monthlyCents > 0) {
      rows.push({ b, family: family(b), expected: b.monthlyCents, paid: 0, invoice: "Due, no invoice yet" });
    }
  }
  return rows.sort((x, y) => x.paid - x.expected - (y.paid - y.expected));
}

export const reconciliationTable: TableDef<ReconRow> = {
  key: "reconciliation",
  title: "Reconciliation",
  rows: (s, p) => reconciliationRows(s, p.month ?? s.anchor.slice(0, 7)),
  id: (x) => x.b.id,
  search: (x) => haystack(x.family),
  filters: [{ key: "gap", label: "Difference", options: [{ value: "1", label: "Only differences" }], test: (x) => x.expected !== x.paid }],
  columns: [
    { key: "family", label: "Family", value: (x) => x.family, sortable: true },
    { key: "students", label: "Students", value: (x, s) => x.b.lines.map((l) => s.students.find((y) => y.id === l.studentId)?.firstName ?? l.studentId).join(", ") },
    { key: "expected", label: "Expected (USD)", value: (x) => cents(x.expected), numeric: true },
    { key: "paid", label: "Paid (USD)", value: (x) => cents(x.paid), numeric: true },
    { key: "difference", label: "Difference (USD)", value: (x) => cents(x.paid - x.expected), sortable: true, numeric: true },
    { key: "invoice", label: "Invoice status", value: (x) => x.invoice },
    { key: "status", label: "Family status", value: (x) => x.b.status.replace(/_/g, " ") },
  ],
  // Most owed first (live): the most negative difference at the top.
  defaultSort: { key: "difference", dir: "asc" },
};

export type NotSetUpRow = { b: BillingAccount; family: string; email: string; sent: string | null };
export const notSetUpTable: TableDef<NotSetUpRow> = {
  key: "not-set-up",
  title: "Not set up",
  rows: (s) =>
    s.billing
      .filter((b) => ["not_sent", "link_sent"].includes(b.status))
      .map((b) => {
        const f = s.families.find((x) => x.id === b.familyId);
        return { b, family: f?.guardianName ?? b.familyId, email: f?.email ?? "", sent: s.familyAdmin.find((x) => x.familyId === b.familyId)?.linkEmailedAt ?? null };
      }),
  id: (x) => x.b.id,
  search: (x) => haystack(x.family, x.email),
  filters: [],
  columns: [
    { key: "family", label: "Family", value: (x) => x.family, sortable: true },
    { key: "email", label: "Email", value: (x) => x.email },
    { key: "monthly", label: "Monthly (USD)", value: (x) => cents(x.b.monthlyCents), numeric: true },
    { key: "sent", label: "Link emailed (UTC)", value: (x) => (x.sent ? x.sent.slice(0, 16).replace("T", " ") : "not sent"), sortable: true },
    { key: "days", label: "Days since link", value: (x, s) => (x.sent ? Math.floor((new Date(s.now).getTime() - new Date(x.sent).getTime()) / 86_400_000) : ""), sortable: true, numeric: true },
  ],
  defaultSort: { key: "days", dir: "desc" },
};

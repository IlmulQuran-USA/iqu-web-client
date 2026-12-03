import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdmin } from "../../data/mock/admin.ts";
import { createMockAdmin, memoryStore } from "../../data/mock/admin-repo.ts";
import { buildDataset } from "../../data/mock/build.ts";
import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import { BOM, csvLine } from "../server/import/csv.ts";
import { COLUMNS, sampleCsv } from "../server/import/students.ts";
import { COUPON_PATTERN, couponCode, rand6 } from "./coupons.ts";
import { opFromForm } from "./forms.ts";
import { checkImport, importOp, IMPORT_KEEP_MS } from "./import.ts";
import { collected, paymentKpis } from "./kpis.ts";
import { messageKindFor, paymentMessage, whatsappHref, whatsappWarning } from "./messages.ts";
import { ageOn, applyOp, billingAdminGate, BILLING_ADMIN_ONLY, billingOf, fullFeeCents, MONEY_OPS, subscribed, validateOp, type Actor, type Op, type OpBody } from "./ops.ts";
import { ACTION_LABEL, auditTable, donationsTable, exportRows, paymentsTable, queryTable, waitlistTable } from "./tables.ts";
import { studentReportTable } from "./tables-more.ts";

/*
 * Portal Batch 2, admin v1: the owner's rules for every admin action
 * (refund roles, fund changes, reasons, audit entries, exports that follow
 * the filters, the CSV import), on the mock data set with a pinned clock.
 */

const NOW = new Date("2026-12-02T16:00:00Z");
const fresh = (): AdminSnapshot => buildAdmin(buildDataset(NOW), NOW);
const BILLING_ADMIN: Actor = { name: "Preview Admin", roles: ["admin", "billing_admin"] };
const ADMIN: Actor = { name: "Team member", roles: ["admin"] };
let n = 0;
const op = (body: OpBody, actor: Actor = BILLING_ADMIN): Op => ({ ...body, id: `b${n++}`, at: NOW.toISOString(), actor: actor.name, roles: actor.roles }) as Op;
const run = (s: AdminSnapshot, body: OpBody, actor: Actor = BILLING_ADMIN) => {
  const e = validateOp(body, s, actor);
  if (!e) applyOp(s, op(body, actor));
  return e;
};
const csvFile = (rows: string[][]) => new TextEncoder().encode(BOM + csvLine(COLUMNS.map((c) => c[0])) + rows.map((r) => csvLine(r)).join(""));
const row = (over: Partial<Record<string, string>>) => {
  const base: Record<string, string> = { "First Name": "Ayesha", "Last Name": "Khan", Guardian: "Sara Khan", Email: "sara.k@example.com", WhatsApp: "+1 214 555 0148", Course: "qaidah", "Days/Week": "4" };
  return COLUMNS.map(([name]) => over[name] ?? base[name] ?? "");
};

/* ── Refunds and waivers ──────────────────────────────────────────────── */

test("refund and waive: only billing admins; everyone else sees the button disabled with the named reason", () => {
  assert.equal(billingAdminGate(["admin", "billing_admin"]), null);
  assert.equal(billingAdminGate(["admin"]), BILLING_ADMIN_ONLY);
  assert.match(BILLING_ADMIN_ONLY, /faijullah/);
  assert.match(BILLING_ADMIN_ONLY, /muhammadnurulahsan/);
  const s = fresh();
  const b = s.billing.find((x) => x.owedMonths.length)!;
  const waive: OpBody = { k: "fam.waive", familyId: b.familyId, month: b.owedMonths[0].month, reason: "Hardship: family lost income" };
  assert.equal(validateOp(waive, s, ADMIN), BILLING_ADMIN_ONLY);
  assert.equal(validateOp(waive, s, BILLING_ADMIN), null);
  assert.equal(validateOp(waive, s, { name: "Teacher", roles: ["teacher"] }), "Only admins can do this.");
});

test("a refund is logged with its amount in cents and its reason; partial refunds keep the payment paid", () => {
  const s = fresh();
  const b = s.billing.find((x) => x.payments.some((p) => p.status === "paid" && p.amountCents >= 2000))!;
  const p = b.payments.find((x) => x.status === "paid" && x.amountCents >= 2000)!;
  assert.equal(run(s, { k: "fam.refund", familyId: b.familyId, paymentId: p.id, cents: 1000, reason: "Class not held: teacher ill" }), null);
  const e = s.audit[0];
  assert.equal(e.action, "fam.refund");
  assert.equal(e.amountCents, 1000);
  assert.equal(e.reason, "Class not held: teacher ill");
  assert.deepEqual(e.actorRoles, ["admin", "billing_admin"]);
  assert.equal(p.status, "paid");
  assert.equal(p.refundedCents, 1000);
  assert.match(run(s, { k: "fam.refund", familyId: b.familyId, paymentId: p.id, cents: p.amountCents, reason: "Charged twice" }) ?? "", /At most \$/);
});

/* ── Reasons and the audit trail ──────────────────────────────────────── */

test("every money action needs a reason, and every applied action writes one audit entry with who and when", () => {
  for (const k of MONEY_OPS) assert.ok(ACTION_LABEL[k], `${k} has a plain label`);
  const s = fresh();
  // A record before the card step: once Stripe bills, the fee is locked (live rule; batch5.test.ts).
  const r = s.registrations.find((x) => x.program === "monthly" && x.courseId && x.familyId && x.agreedFeeCents === null && !x.couponCode && !x.archived && !subscribed(billingOf(s, x.familyId)))!;
  const fam = s.billing.find((b) => b.familyId !== r.familyId && b.lines.length < 6 && b.status !== "canceled")!;
  const bodies: OpBody[] = [
    { k: "reg.agreedFee", ref: r.reference, cents: 5000, fund: "zakat", reason: "" },
    { k: "reg.existing", ref: r.reference, value: true, reason: " " },
    { k: "reg.family", ref: r.reference, familyId: fam.familyId, reason: "" },
    { k: "fam.left", ref: r.reference, reason: "" },
  ];
  for (const body of bodies) assert.match(validateOp(body, s, BILLING_ADMIN) ?? "", /reason/i, body.k);

  const before = s.audit.length;
  const done: OpBody[] = [
    { k: "reg.status", ref: r.reference, status: "contacted" },
    { k: "reg.agreedFee", ref: r.reference, cents: 5000, fund: "zakat", reason: "Hardship" },
    { k: "reg.family", ref: r.reference, familyId: fam.familyId, reason: "Sibling of an enrolled child" },
    { k: "coupon.toggle", code: s.coupons[0].code },
    { k: "app.status", target: s.applications[0].id, status: "contacted" },
    { k: "donations.sync" },
  ];
  for (const body of done) assert.equal(run(s, body), null, body.k);
  assert.equal(s.audit.length, before + done.length);
  for (const e of s.audit.slice(0, done.length)) {
    assert.equal(e.actor, "Preview Admin");
    assert.equal(e.at, NOW.toISOString());
  }
  assert.equal(s.audit.find((e) => e.action === "reg.family")?.reason, "Sibling of an enrolled child");
});

test("adding a sibling puts the child on the family's one subscription, with no discount line", () => {
  const s = fresh();
  const r = s.registrations.find((x) => x.program === "monthly" && x.courseId && x.agreedFeeCents === null && !x.couponCode && !x.archived)!;
  const fam = s.billing.find((b) => b.familyId !== r.familyId && b.lines.length < 6 && b.status === "active")!;
  const total = fam.monthlyCents;
  assert.equal(run(s, { k: "reg.family", ref: r.reference, familyId: fam.familyId, reason: "Sibling" }), null);
  assert.equal(fam.monthlyCents, total + fullFeeCents(r)!);
  assert.equal(fam.lines.at(-1)!.help, null);
});

test("stop and resume billing: each needs a reason, is logged, and resume only follows a stop", () => {
  const s = fresh();
  const b = s.billing.find((x) => x.status === "active")!;
  assert.equal(validateOp({ k: "fam.billing", familyId: b.familyId, action: "resume", reason: "Back" }, s, ADMIN), "Billing is not stopped.");
  assert.match(validateOp({ k: "fam.billing", familyId: b.familyId, action: "stop", reason: "" }, s, ADMIN) ?? "", /reason/);
  assert.equal(run(s, { k: "fam.billing", familyId: b.familyId, action: "stop", reason: "Moved: travelling" }, ADMIN), null);
  assert.equal(b.status, "ending");
  assert.equal(run(s, { k: "fam.billing", familyId: b.familyId, action: "resume", reason: "Returned" }, ADMIN), null);
  assert.equal(b.status, "active");
  assert.deepEqual(s.audit.slice(0, 2).map((a) => a.action), ["fam.billing", "fam.billing"]);
});

/* ── Coupons ──────────────────────────────────────────────────────────── */

test("coupon codes: the live format with six random characters, generated at save", () => {
  const code = couponCode("hifz", "2026-12-02", "percent", 25, rand6([1, 2, 3, 250, 255, 30]));
  assert.match(code, COUPON_PATTERN);
  assert.equal(code.split("-")[2].length, 6);
  assert.match(code, /^HFZ-261202-/);
  // Live generate_code: a fixed discount is F + its dollars rounded ($12.50 → F13), and that code passes the pattern.
  const fixed = couponCode("ALL", "2026-12-02", "fixed", 1250, "ABCDEF");
  assert.equal(fixed, "ALL-261202-ABCDEF-F13");
  assert.match(fixed, COUPON_PATTERN);
  assert.doesNotMatch("ALL-261202-ABCDEF-12.5", COUPON_PATTERN);
  for (const c of fresh().coupons) assert.match(c.code, COUPON_PATTERN, c.code);
  // A blank code in the form is left for the server to make.
  const form = new FormData();
  for (const [k, v] of Object.entries({ k: "coupon.create", code: "", occasion: "Eid", courseKey: "ALL", type: "percent", value: "10", maxUses: "", expiresOn: "2027-01-01" })) form.set(k, v);
  const body = opFromForm(form);
  assert.equal(body?.k === "coupon.create" && body.code, "");
  assert.equal(body?.k === "coupon.create" && body.maxUses, 1);
});

/* ── Add an existing student (P11) ────────────────────────────────────── */

test("add existing student: age 4 to 100, a guardian under 18, preferred days no more than classes, duplicate guard with Save anyway", () => {
  const s = fresh();
  const base: OpBody = { k: "student.add", ref: "", firstName: "Hamza", lastName: "Noor", dob: "2015-05-01", email: "noor.family@example.com", whatsapp: "+1 713 555 0190", guardianName: "Ruqayyah Noor", courseId: "quran-nazirah", days: 3, preferredDays: ["Monday"], window: { from: "17:00", to: "18:00", zone: "America/Chicago" }, agreedCents: null, zakat: false, note: "", reason: "Studies with us already", force: false };
  assert.equal(ageOn("2015-05-01", "2026-12-02"), 11);
  assert.match(validateOp({ ...base, guardianName: "" }, s, ADMIN) ?? "", /guardian/);
  assert.match(validateOp({ ...base, dob: "2025-01-01" }, s, ADMIN) ?? "", /4 to 100/);
  assert.match(validateOp({ ...base, preferredDays: ["Monday", "Tuesday", "Wednesday", "Thursday"] }, s, ADMIN) ?? "", /at most 3/);
  assert.match(validateOp({ ...base, window: { from: "18:00", to: "17:00", zone: "America/Chicago" } }, s, ADMIN) ?? "", /start before/);
  assert.equal(run(s, base, ADMIN), null);
  const added = s.registrations[0];
  assert.equal(added.existingStudent, true, "no free month");
  assert.equal(added.createdVia, "admin");
  assert.equal(added.window?.zone, "America/Chicago");
  assert.match(validateOp(base, s, ADMIN) ?? "", /Save anyway/);
  assert.equal(validateOp({ ...base, force: true }, s, ADMIN), null);
});

/* ── Settings ─────────────────────────────────────────────────────────── */

test("settings: thresholds validated and logged with a reason; hero limits; the billing day never changes", () => {
  const s = fresh();
  assert.match(validateOp({ k: "settings", patch: { billingDay: 15 }, reason: "x y z" }, s, ADMIN) ?? "", /1st/);
  assert.match(validateOp({ k: "settings", patch: { thresholds: { presentPercent: 50, partialPercent: 60, noShowAlertMinutes: 10 } }, reason: "Calibration" }, s, ADMIN) ?? "", /Present must be above/);
  assert.match(validateOp({ k: "settings", patch: { thresholds: { presentPercent: 70, partialPercent: 30, noShowAlertMinutes: 10 } }, reason: "" }, s, ADMIN) ?? "", /reason/);
  assert.match(validateOp({ k: "settings", patch: { homeHero: { concept: "B", headline: "x".repeat(71), subhead: "" } }, reason: "" }, s, ADMIN) ?? "", /70/);
  assert.equal(run(s, { k: "settings", patch: { thresholds: { presentPercent: 75, partialPercent: 30, noShowAlertMinutes: 10 } }, reason: "Phase 0 calibration" }, ADMIN), null);
  assert.equal(s.settings.thresholds.presentPercent, 75);
  assert.equal(s.audit[0].reason, "Phase 0 calibration");
});

/* ── Exports follow the visible filters ───────────────────────────────── */

test("more exports follow their filters: donations, waitlist, payments by month, audit, reports by period", () => {
  const s = fresh();
  for (const [def, params] of [
    [donationsTable, { status: "succeeded", type: "recurring" }],
    [waitlistTable, { country: "GB" }],
    [paymentsTable, { month: "2026-11", status: "paid" }],
    [auditTable, { money: "1" }],
    [studentReportTable, { range: "week" }],
  ] as const) {
    const visible = queryTable(def as never, s, params as never, { paged: false });
    const exp = exportRows(def as never, s, params as never);
    assert.equal(exp.rows.length, visible.total, def.key);
    if (def.key !== "report-students") assert.ok(exportRows(def as never, s, {}).rows.length >= exp.rows.length, def.key);
  }
  assert.ok(exportRows(paymentsTable, s, { month: "2026-11" }).rows.every((r) => r[2] === "2026-11"));
});

/* ── CSV import (P12 over the P5 checker) ─────────────────────────────── */

test("CSV import: preview marks rows OK, Warning or Rejected and writes nothing; duplicates of current records are rejected", async () => {
  const s = fresh();
  const existing = s.registrations.find((r) => r.program === "monthly" && r.guardianName)!;
  const bytes = csvFile([
    row({}),
    row({ "First Name": "Bilal", Email: "bilal@example.com", Course: "" }),
    row({ "First Name": "", Email: "x@example.com" }),
    row({ "First Name": existing.firstName, "Last Name": existing.lastName, Email: existing.email }),
    row({ "First Name": "Zara", Email: "zara@example.com", Course: "hifz", "Days/Week": "5", "Agreed Monthly Fee": "50", Zakat: "Yes" }),
  ]);
  const before = s.registrations.length;
  const checked = await checkImport(bytes, "students.csv", s, { now: NOW, user: "admin@ilmulquranus.org", dry: false });
  assert.ok("preview" in checked);
  const { preview } = checked;
  assert.deepEqual(preview.counts, { ok: 2, warning: 1, error: 2 });
  assert.match(preview.rows.find((r) => r.name.startsWith(existing.firstName))!.messages.join(" "), /Already in the enrollment records/);
  assert.match(preview.resultsCsv, /ERROR/);
  assert.equal(s.registrations.length, before, "checking writes nothing");
  // The sample file passes as it is.
  const sample = await checkImport(new TextEncoder().encode(sampleCsv()), "sample.csv", s, { now: NOW, user: "a", dry: true });
  assert.ok("preview" in sample && sample.preview.counts.error === 0);
});

test("CSV import: confirm checks the same file again, imports the rows that passed as existing students, once", async () => {
  const store = memoryStore();
  const repo = createMockAdmin(() => ({ data: buildDataset(NOW), now: NOW }), store);
  const s = await repo.snapshot();
  const bytes = csvFile([row({}), row({ "First Name": "Zara", Email: "zara@example.com", Course: "hifz", "Days/Week": "5", "Agreed Monthly Fee": "50", Zakat: "Yes" }), row({ "First Name": "", Email: "x@example.com" })]);
  const checked = await checkImport(bytes, "students.csv", s, { now: NOW, user: "a", dry: false });
  assert.ok("preview" in checked);
  const { sha, created } = checked.preview;

  assert.match(JSON.stringify(await importOp(csvFile([row({ "First Name": "Other" })]), "students.csv", s, { now: NOW, user: "a", sha, created })), /not the file that was checked/);
  assert.match(JSON.stringify(await importOp(bytes, "students.csv", s, { now: new Date(NOW.getTime() + IMPORT_KEEP_MS + 1), user: "a", sha, created })), /expired/);

  const made = await importOp(bytes, "students.csv", s, { now: NOW, user: "a", sha, created });
  assert.ok("op" in made && made.op.k === "import");
  assert.equal(made.op.rows.length, 2, "the rejected row is skipped");
  const result = await repo.apply(made.op, ADMIN);
  assert.equal(result.ok, true);
  const s1 = await repo.snapshot();
  const imported = s1.registrations.filter((r) => r.createdVia === "import" && r.createdAt === NOW.toISOString());
  assert.equal(imported.length, 2);
  assert.ok(imported.every((r) => r.existingStudent === true && r.status === "enrolled"));
  const zara = imported.find((r) => r.firstName === "Zara")!;
  assert.equal(zara.agreedFeeCents, 5000);
  assert.equal(zara.agreedFeeFund, "zakat", "Zakat: Yes on a reduction sets the Zakat fund");
  assert.equal(s1.audit[0].action, "import");

  // One import per checked file.
  const again = await repo.apply(made.op, ADMIN);
  assert.equal(again.ok, false);
  // And the same students in another file are now duplicates.
  const re = await checkImport(bytes, "again.csv", s1, { now: NOW, user: "a", dry: false });
  assert.ok("preview" in re && re.preview.counts.error === 3);
});

/* ── Messages and money ───────────────────────────────────────────────── */

test("WhatsApp messages are the live plugin's four kinds, and a funded child is a scholarship, never a $0 line", () => {
  const s = fresh();
  const b = s.billing.find((x) => x.familyId === "f-siddiqui")!;
  const students = s.students.filter((x) => x.familyId === "f-siddiqui");
  const msg = (kind: Parameters<typeof paymentMessage>[0], billing = b, zelleEnd: string | null = null) =>
    paymentMessage(kind, { family: { guardianName: "Amina Siddiqui" }, billing, students, link: "[link]", firstCharge: "2027-01-01", zelleEnd });

  const setup = msg("setup", { ...b, freeMonth: null, owedMonths: [] }, "2027-01-15");
  assert.match(setup, /^Assalamu alaikum Amina,\n\nStarting this month, tuition for /);
  assert.match(setup, /First payment: 1 Jan 2027 \(January tuition\)/);
  assert.match(setup, /Nothing is charged before 1 Jan 2027\.\nFrom 15 Jan 2027, tuition can no longer be sent by Zelle\./);
  assert.match(setup, /No child's place is ever affected by cost\./);
  assert.match(setup, /Maryam's classes are fully covered by a scholarship/);
  assert.doesNotMatch(setup, /\$0\b/);
  assert.match(setup, /\n\nNeed help\? Contact us:\nEmail: .+\nWhatsApp: .+\nFacebook: .+\n\nJazakum Allahu khayran,\nIlm-Ul-Quran USA$/);
  assert.doesNotMatch(msg("setup", { ...b, freeMonth: null, owedMonths: [] }), /Zelle/);

  const free = msg("setup", { ...b, freeMonth: { from: "2026-12-01", to: "2026-12-31" } });
  assert.match(free, /The first month of classes is free\./);
  assert.match(free, /First month: free/);

  // A month missed before the card is charged with the first payment (live first_payment).
  const missed = msg("setup", { ...b, freeMonth: null, owedMonths: [{ month: "2026-12", amountCents: b.monthlyCents }] });
  assert.match(missed, /First payment: 1 Jan 2027 — \$[\d,.]+ \(December and January tuition\)/);

  const problem = msg("problem", { ...b, status: "past_due", nextChargeOn: "2027-02-01" });
  assert.match(problem, /We will try again automatically\./);
  assert.match(problem, /If it is still unpaid, it will be charged together with next month's tuition on 1 Feb 2027\./);
  assert.doesNotMatch(msg("problem", { ...b, status: "paused" }), /still unpaid/);
  assert.match(msg("stopped"), /has now stopped, and nothing more will be charged\./);
  assert.match(msg("account"), /Here is your family's private billing page for /);

  // All covered: never a dollar amount.
  const allFunded = { ...b, monthlyCents: 0, lines: b.lines.map((l) => ({ ...l, monthlyCents: 0 })) };
  assert.match(msg("account", allFunded), /Monthly tuition: covered by a scholarship/);
  assert.doesNotMatch(msg("account", allFunded), /\$/);

  // The kind follows the status only (live message_kind).
  assert.equal(messageKindFor({ ...b, status: "link_sent" }), "setup");
  assert.equal(messageKindFor({ ...b, status: "unpaid" }), "problem");
  assert.equal(messageKindFor({ ...b, status: "canceled" }), "stopped");
  assert.equal(messageKindFor({ ...b, status: "ending" }), "account");
  assert.equal(messageKindFor({ ...b, status: "active", owedMonths: [{ month: "2026-10", amountCents: 100 }] }), "account");

  assert.match(whatsappHref("+1 (713) 555-0101", "Hi") ?? "", /^https:\/\/wa\.me\/17135550101\?text=Hi$/);
  assert.equal(whatsappHref("12", "Hi"), null);
  assert.match(whatsappWarning("(713) 555-0101") ?? "", /no country code/);
  assert.equal(whatsappWarning("+1 (713) 555-0101"), null);
  assert.equal(whatsappWarning("+880 1711 000000"), null);
});

test("payment numbers stay in integer cents", () => {
  const s = fresh();
  const k = paymentKpis(s, "2026-11");
  for (const v of [k.collected, k.expected, k.outstanding, k.recurring, k.average]) assert.ok(Number.isInteger(v));
  assert.equal(k.collected, collected(s, "2026-11"));
});

test("saved through the session store, actions on applications, feedback and flags reach their target (an op's own id never overwrites it)", async () => {
  const store = memoryStore();
  const repo = createMockAdmin(() => ({ data: buildDataset(NOW), now: NOW }), store);
  const s0 = await repo.snapshot();
  const app = s0.applications.find((a) => a.status === "new")!;
  const fb = s0.feedback[0];
  const flag = s0.flags.find((f) => !f.resolved)!;
  for (const body of [
    { k: "app.status", target: app.id, status: "contacted" },
    { k: "feedback.note", target: fb.id, note: "Called back" },
    { k: "flag.resolve", target: flag.id, note: "Make-up booked" },
  ] as OpBody[]) {
    const r = await repo.apply(body, ADMIN);
    assert.equal(r.ok, true, body.k);
  }
  const s1 = await repo.snapshot();
  assert.equal(s1.applications.find((a) => a.id === app.id)!.status, "contacted");
  assert.equal(s1.feedback.find((f) => f.id === fb.id)!.note, "Called back");
  assert.equal(s1.flags.find((f) => f.id === flag.id)!.resolved, true);
});

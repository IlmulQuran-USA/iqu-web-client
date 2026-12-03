import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdmin } from "../../data/mock/admin.ts";
import { buildDataset } from "../../data/mock/build.ts";
import type { AdminSnapshot, RegistrationRecord } from "../../data/contracts/admin.ts";
import type { BillingAccount, BillingStatus } from "../../data/contracts/billing.ts";
import { notInIqu } from "../../data/contracts/admin.ts";
import { birthdayMessage, isBirthday, todaysBirthdays } from "./birthday.ts";
import { collectedViaStripe, dashboard, feePill, payoutCards } from "./kpis.ts";
import { opFromForm } from "./forms.ts";
import { applyOp, lastPaidLine, MAX_KIDS, priceGuard, removeGuard, validateOp, type Actor, type Op, type OpBody } from "./ops.ts";
import { couponState, discountBreakdown, exportRows, registrationsTable } from "./tables.ts";
import { billingReportTable, reconciliationRows } from "./tables-more.ts";

/*
 * Parity batch 5 (admin rules, live iqu-registration 3.7.22, read 3 Dec 2026): the price guards of the student page
 * (gap 16), removing one student from a family's billing (gap 17) and the coupon rules (gap 22). Each rule is checked
 * in both directions on the mock data set with a pinned clock.
 */

const NOW = new Date("2026-12-02T16:00:00Z");
const fresh = (): AdminSnapshot => buildAdmin(buildDataset(NOW), NOW);
const ADMIN: Actor = { name: "Team member", roles: ["admin"] };
let n = 0;
const run = (s: AdminSnapshot, body: OpBody) => {
  const e = validateOp(body, s, ADMIN);
  if (!e) applyOp(s, { ...body, id: `g${n++}`, at: NOW.toISOString(), actor: ADMIN.name, roles: ADMIN.roles } as Op);
  return e;
};
const REASON = "Agreed with the family";

/** A monthly website record on a family billing account, with that account set to `status`. */
function setup(status: BillingStatus) {
  const s = fresh();
  const r = s.registrations.find((x) => x.program === "monthly" && x.familyId && x.courseId && s.billing.some((b) => b.familyId === x.familyId && b.lines.length >= 2))!;
  const b = s.billing.find((x) => x.familyId === r.familyId)!;
  b.status = status;
  Object.assign(r, { createdVia: "public", agreedFeeCents: null, agreedFeeFund: null, couponCode: null } satisfies Partial<RegistrationRecord>);
  return { s, r, b };
}

test("gap 16: card pending only for website enrollments", () => {
  const { s, r } = setup("active");
  r.status = "enrolled";
  assert.equal(validateOp({ k: "reg.status", ref: r.reference, status: "card_pending" }, s, ADMIN), null);
  for (const via of ["admin", "import"] as const) {
    r.createdVia = via;
    assert.match(validateOp({ k: "reg.status", ref: r.reference, status: "card_pending" }, s, ADMIN) ?? "", /only for enrollments from the website/);
    assert.equal(validateOp({ k: "reg.status", ref: r.reference, status: "enrolled" }, s, ADMIN), null, "other statuses stay open");
  }
});

test("gap 16: existing-student toggle only on a website row with no billing yet", () => {
  const { s, r } = setup("not_sent");
  const body: OpBody = { k: "reg.existing", ref: r.reference, value: true, reason: REASON };
  assert.match(validateOp(body, s, ADMIN) ?? "", /Billing is already set up/);
  r.familyId = null;
  assert.equal(validateOp(body, s, ADMIN), null);
  r.createdVia = "import";
  assert.match(validateOp(body, s, ADMIN) ?? "", /Only an enrollment from the website/);
});

test("gap 16: course, agreed fee and coupon are locked once Stripe bills, and open before (link sent)", () => {
  const coupon = (s: AdminSnapshot) => s.coupons.find((c) => couponState(c, s.anchor) === "active" && c.courseKey === "ALL")!;
  for (const [status, locked] of [["link_sent", false], ["not_sent", false], ["active", true], ["past_due", true], ["ending", true]] as const) {
    const { s, r } = setup(status);
    const otherCourse = r.courseId === "quran-hifz" ? "noorani-qaidah" : "quran-hifz";
    const course = validateOp({ k: "reg.course", ref: r.reference, courseId: otherCourse, days: 4, reason: REASON }, s, ADMIN);
    const fee = validateOp({ k: "reg.agreedFee", ref: r.reference, cents: 5000, fund: "zakat", reason: REASON }, s, ADMIN);
    const apply = validateOp({ k: "reg.coupon", ref: r.reference, code: coupon(s).code, reason: REASON }, s, ADMIN);
    for (const [what, e] of [["course", course], ["fee", fee], ["coupon", apply]] as const) {
      if (locked) assert.equal(e, `Monthly billing is already running in Stripe, so the ${what} cannot be changed here.`, `${status} ${what}`);
      else assert.equal(e, null, `${status} ${what}`);
    }
  }
});

test("gap 16: one discount at a time, and a coupon must fit the new course", () => {
  const { s, r } = setup("link_sent");
  const all = s.coupons.find((c) => couponState(c, s.anchor) === "active" && c.courseKey === "ALL")!;
  assert.equal(run(s, { k: "reg.coupon", ref: r.reference, code: all.code, reason: REASON }), null);
  assert.equal(validateOp({ k: "reg.agreedFee", ref: r.reference, cents: 5000, fund: "zakat", reason: REASON }, s, ADMIN), "An agreed fee cannot be set while a coupon is applied. Remove the coupon first.");
  assert.equal(validateOp({ k: "reg.coupon", ref: r.reference, code: all.code, reason: REASON }, s, ADMIN), "Remove the current coupon first.");
  // An all-courses coupon fits any course; a course coupon only its own.
  assert.equal(validateOp({ k: "reg.course", ref: r.reference, courseId: "quran-hifz", days: 4, reason: REASON }, s, ADMIN), null);
  all.courseKey = "arabic";
  assert.match(validateOp({ k: "reg.course", ref: r.reference, courseId: "quran-hifz", days: 4, reason: REASON }, s, ADMIN) ?? "", /^This coupon is for .+ only\. Remove the coupon first\.$/);
  s.coupons = s.coupons.filter((c) => c.code !== all.code);
  assert.equal(validateOp({ k: "reg.course", ref: r.reference, courseId: "quran-hifz", days: 4, reason: REASON }, s, ADMIN), "The coupon on this record no longer exists. Remove the coupon first.");

  const t = setup("link_sent");
  assert.equal(run(t.s, { k: "reg.agreedFee", ref: t.r.reference, cents: 5000, fund: "zakat", reason: REASON }), null);
  const c2 = t.s.coupons.find((c) => couponState(c, t.s.anchor) === "active" && c.courseKey === "ALL")!;
  assert.equal(validateOp({ k: "reg.coupon", ref: t.r.reference, code: c2.code, reason: REASON }, t.s, ADMIN), "A coupon cannot be applied while an agreed fee is set. Clear the agreed fee first.");
  assert.equal(priceGuard(t.s, t.r, "clearFee"), null, "clearing is allowed before Stripe bills");
});

test("gap 17: remove one student only while Stripe bills two or more; the last paid student stops the family", () => {
  for (const status of ["link_sent", "not_sent", "canceled", "ending"] as const) assert.match(removeGuard({ ...setup(status).b }) ?? "", /only while monthly billing runs in Stripe/, status);

  const { s, b } = setup("active");
  const solo: BillingAccount = { ...b, lines: b.lines.slice(0, 1) };
  assert.match(removeGuard(solo) ?? "", /only student .* Use Stop billing instead/);

  // Two paid lines: one comes off, the family keeps billing.
  b.lines.forEach((l) => (l.monthlyCents = l.fullCents));
  b.monthlyCents = b.lines.reduce((x, l) => x + l.monthlyCents, 0);
  const [first, second] = b.lines;
  assert.equal(lastPaidLine(b, first.studentId), false);
  assert.equal(run(s, { k: "fam.billing", familyId: b.familyId, action: "remove", studentId: first.studentId, reason: "Moved" }), null);
  assert.equal(b.status, "active");
  assert.ok(!b.lines.some((l) => l.studentId === first.studentId));

  // The other student is now on a full scholarship: the remaining paid line is the last one billed.
  const t = setup("active");
  t.b.lines.forEach((l, i) => (l.monthlyCents = i === 0 ? l.fullCents : 0));
  const last = t.b.lines[0].studentId;
  assert.equal(lastPaidLine(t.b, last), true);
  assert.equal(run(t.s, { k: "fam.billing", familyId: t.b.familyId, action: "remove", studentId: last, reason: "Moved" }), null);
  assert.equal(t.b.status, "ending", "Stop billing for the whole family");
  assert.ok(t.b.lines.some((l) => l.studentId === last), "the line stays until billing ends");
  void second;
});

test("gap 22: coupon state precedence and the five-way discount total", () => {
  const s = fresh();
  const c = { ...s.coupons[0], status: "disabled" as const, expiresOn: "2020-01-01", maxUses: 1, used: 1 };
  assert.equal(couponState(c, s.anchor), "disabled", "Disabled wins");
  assert.equal(couponState({ ...c, status: "active" }, s.anchor), "expired", "then Expired");
  assert.equal(couponState({ ...c, status: "active", expiresOn: "2099-01-01" }, s.anchor), "used_up", "then Used up");
  assert.equal(couponState({ ...c, status: "active", expiresOn: "2099-01-01", maxUses: 0 }, s.anchor), "active", "0 = unlimited");

  const d = discountBreakdown(s);
  assert.deepEqual(
    d.rows.map((r) => r.key),
    ["full", "percent", "fixed", "admin", "special"],
  );
  assert.equal(d.total, s.ledger.reduce((x, l) => x + l.amountCents, 0), "every ledger row counted once");
  for (const r of d.rows) assert.ok(Number.isInteger(r.cents) && r.cents >= 0);
});

test("gap 14: the overview's funnel, breakdown and Stripe total follow the live definitions", () => {
  const s = fresh();
  const d = dashboard(s);
  assert.deepEqual(
    d.funnel.map((f) => f.key),
    ["card_pending", "completed", "pending_review", "expired", "paid", "needs_review"],
  );
  const needs = s.registrations.filter((r) => !r.archived && r.reviewReasons.some((x) => !x.resolvedAt)).length;
  assert.equal(d.funnel.find((f) => f.key === "needs_review")!.value, needs, "any open reason, not a status");
  assert.equal(d.breakdown.length, 5);
  assert.equal(d.breakdown.reduce((n, b) => n + b.value, 0), d.total, "the five programs add up to the total");
  assert.equal(d.free.website + d.free.imported + d.free.admin, d.free.total);
  // One source for the card and the chart; all time, so at least this month's money.
  const st = collectedViaStripe(s);
  assert.equal(st.total, st.parts.reduce((n, p) => n + p.value, 0));
  assert.ok(d.stripe.total >= 0 && Number.isInteger(d.stripe.total));
  // Imported rows are left out of the weekly chart.
  const imported = s.registrations.find((r) => r.createdVia === "import" && !r.archived);
  if (imported) {
    const before = d.weeks.reduce((n, w) => n + w.value, 0);
    imported.createdAt = `${s.anchor}T12:00:00Z`;
    assert.equal(dashboard(s).weeks.reduce((n, w) => n + w.value, 0), before);
  }
  // The fee pill: a family on its free month, a failed payment, no billing yet; Weekend has none.
  const r = s.registrations.find((x) => x.program === "monthly" && x.familyId && s.billing.some((b) => b.familyId === x.familyId))!;
  const b = s.billing.find((x) => x.familyId === r.familyId)!;
  b.status = "free_month";
  assert.equal(feePill(s, r), "free");
  b.status = "past_due";
  assert.equal(feePill(s, r), "failed");
  assert.equal(feePill(s, { ...r, familyId: null }), "pending");
  assert.equal(feePill(s, { ...r, program: "weekend_new" }), null);
});

test("gap 15: birthday wishes A (18+, to the student) and B (under 18, to the parent), with the hadith and a wa.me link", () => {
  const a = birthdayMessage("Farhana", 19);
  assert.equal(a.version, "A");
  assert.match(a.text, /^Assalamu Alaikum wa Rahmatullahi wa Barakatuh, Farhana!/);
  const b = birthdayMessage("Yusuf", 9);
  assert.equal(b.version, "B");
  assert.match(b.text, /Today Yusuf completes 9 years, alhamdulillah\./);
  for (const m of [a.text, b.text]) {
    assert.match(m, /five before five/);
    assert.match(m, /\(al-Hakim, al-Mustadrak 7846\)/);
    assert.doesNotMatch(m, /Qur'an/, "always Quran, no apostrophe");
    assert.match(m, /With du'as,\nIlm-Ul-Quran USA$/);
  }
  assert.equal(isBirthday("2012-02-29", "2027-02-28"), true, "29 Feb on 28 Feb in a common year");
  assert.equal(isBirthday("2012-02-29", "2028-02-28"), false, "but not in a leap year");

  const s = fresh();
  const kid = s.registrations.find((r) => r.program === "monthly" && r.status === "enrolled" && !r.archived && !r.leftAt && r.dob)!;
  kid.dob = `${Number(s.anchor.slice(0, 4)) - 10}${s.anchor.slice(4)}`;
  kid.whatsapp = "+1 (713) 555-0101";
  const row = todaysBirthdays(s).find((x) => x.reference === kid.reference)!;
  assert.equal(row.age, 10);
  assert.equal(row.to, "guardian");
  assert.match(row.href ?? "", /^https:\/\/wa\.me\/17135550101\?text=/);
  kid.whatsapp = "";
  assert.equal(todaysBirthdays(s).find((x) => x.reference === kid.reference)!.href, null, "no number: the button is disabled");
  kid.archived = true;
  assert.ok(!todaysBirthdays(s).some((x) => x.reference === kid.reference), "archived students are left out");
});

test("gap 18: payout cards and the Not in IQU line", () => {
  const s = fresh();
  const c = payoutCards(s);
  const ym = s.anchor.slice(0, 7);
  assert.equal(c.thisMonth.cents, s.payouts.filter((p) => p.status === "paid" && p.arrival.startsWith(ym)).reduce((n, p) => n + p.amountCents, 0));
  assert.equal(c.next?.status, "in_transit");
  assert.ok(s.payouts.some((p) => p.lines.some(notInIqu)), "the sample has one line from outside IQU");
  assert.equal(notInIqu({ family: "Amina Siddiqui", customer: "cus_x", students: "", type: "tuition", grossCents: 1, feeCents: 0, refundCents: 0 }), false);
  s.payouts = s.payouts.filter((p) => p.status !== "in_transit");
  assert.equal(payoutCards(s).next, null);
});

test("gap 19: reconciliation adds months due but not invoiced, most owed first; the students dataset leaves out who left", () => {
  const s = fresh();
  const ym = s.anchor.slice(0, 7);
  const next = s.billing.find((b) => b.status === "active" && b.monthlyCents > 0)!;
  next.payments = next.payments.filter((p) => p.month !== ym);
  next.nextChargeOn = `${ym}-01`;
  const rows = reconciliationRows(s, ym);
  const due = rows.find((r) => r.b.id === next.id)!;
  assert.equal(due.invoice, "Due, no invoice yet");
  assert.equal(due.expected, next.monthlyCents);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].paid - rows[i - 1].expected <= rows[i].paid - rows[i].expected, "most owed first");

  const left = s.registrations.find((r) => r.program === "monthly" && !r.archived)!;
  left.leftAt = NOW.toISOString();
  assert.ok(!billingReportTable.rows(s, {}).some((x) => x.r.reference === left.reference));
});

test("gap 23: the registrations export carries the live column names in the live order; the screen keeps its own", () => {
  const s = fresh();
  const { header } = exportRows(registrationsTable, s, {});
  const live = ["ID", "Form Type", "First Name", "Last Name", "Email", "Age", "Date of Birth", "Country Origin", "Country Residence", "Quran Level", "Course", "Days/Week"];
  assert.deepEqual(header.slice(0, live.length), live);
  for (const name of ["Coupon Code", "Special Discount", "Preferred Days", "Time Slot", "Languages", "WhatsApp", "Teacher Pref", "Referral", "Guardian", "Payment Status", "Status", "Created Via"]) assert.ok(header.includes(name), name);
  assert.ok(header.indexOf("Status") < header.indexOf("Created Via"));
  assert.ok(!header.includes("Student") && !header.includes("Ref"), "screen-only columns stay off the file");
  assert.equal(new Set(header).size, header.length, "no column twice");
});

test("owner answers, 3 Dec 2026: 6 students per family billing, the Zelle end date editable as live", () => {
  // The cap (live MAX_KIDS = 6): a 7th student is refused with the live sentence; a 6th is still accepted.
  const { s, r, b } = setup("active");
  const other = s.registrations.find((x) => x.program === "monthly" && x.courseId && x.familyId !== r.familyId && !b.lines.some((l) => l.studentId === x.studentId))!;
  const filler = (i: number) => ({ ...b.lines[0], studentId: `filler-${i}` });
  b.lines = [...b.lines.slice(0, 1), ...Array.from({ length: MAX_KIDS - 2 }, (_, i) => filler(i))];
  assert.equal(validateOp({ k: "reg.family", ref: other.reference, familyId: b.familyId, reason: REASON }, s, ADMIN), null);
  b.lines.push(filler(99));
  assert.equal(validateOp({ k: "reg.family", ref: other.reference, familyId: b.familyId, reason: REASON }, s, ADMIN), "This family already has 6 students on billing, the most one billing record can have.");

  // Zelle: a real date or empty (cleared); anything else saves nothing. A reason is asked for, like every setting.
  const form = (v: string) => {
    const f = new FormData();
    for (const [k, val] of [["k", "settings"], ["zelleEnd", v], ["reason", REASON]]) f.set(k, val);
    return opFromForm(f);
  };
  assert.deepEqual((form("2027-01-31") as { patch: unknown }).patch, { zelleEndDate: "2027-01-31" });
  assert.deepEqual((form("") as { patch: unknown }).patch, { zelleEndDate: null });
  for (const bad of ["2027-02-30", "31/01/2027", "soon"]) assert.equal(validateOp({ k: "settings", patch: { zelleEndDate: bad }, reason: REASON }, s, ADMIN), "That date is not valid. Nothing was saved.", bad);
  assert.equal(run(s, { k: "settings", patch: { zelleEndDate: "2027-01-31" }, reason: REASON }), null);
  assert.equal(s.settings.zelleEndDate, "2027-01-31");
  assert.match(validateOp({ k: "settings", patch: { zelleEndDate: null }, reason: "" }, s, ADMIN) ?? "", /reason/);
});

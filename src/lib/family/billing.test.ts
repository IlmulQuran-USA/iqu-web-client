import assert from "node:assert/strict";
import { test } from "node:test";
import type { BillingAccount, BillingLine, Payment } from "../../data/contracts/billing.ts";
import { dayText, familyBilling, helpText, onTheFirst, previewAccount, usd } from "./billing.ts";

/* Portal Batch 3: what a family sees on /p/billing (PRODUCT decisions 2 and 4, K1; Tuition & refunds policy §5). */

const KIDS = [
  { id: "s-yusuf", firstName: "Yusuf" },
  { id: "s-maryam", firstName: "Maryam" },
];
const YUSUF: BillingLine = { studentId: "s-yusuf", courseId: "quran-hifz", daysPerWeek: 5, fullCents: 10000, help: { level: 30, fund: "zakat" }, monthlyCents: 7000 };
const MARYAM: BillingLine = { studentId: "s-maryam", courseId: "noorani-qaidah", daysPerWeek: 3, fullCents: 6000, help: { level: "full", fund: "zakat" }, monthlyCents: 0 };
const paid = (month: string, cents = 7000): Payment => ({ id: `pay-${month}`, month, amountCents: cents, status: "paid", on: `${month}-01`, attempts: 1, failureReason: null });
const account = (over: Partial<BillingAccount> = {}): BillingAccount => ({
  id: "b-1",
  familyId: "f-siddiqui",
  status: "active",
  lines: [YUSUF, MARYAM],
  monthlyCents: 7000,
  nextChargeOn: "2027-01-01",
  method: { kind: "card", brand: "Visa", last4: "4242" },
  payments: [paid("2026-10"), paid("2026-11"), paid("2026-12")],
  owedMonths: [],
  freeMonth: { from: "2026-06-20", to: "2026-07-20" },
  ...over,
});
const TODAY = "2026-12-02";

test("the next charge is always on a 1st", () => {
  assert.equal(onTheFirst("2026-12-01"), "2026-12-01");
  assert.equal(onTheFirst("2026-12-02"), "2027-01-01");
  assert.equal(onTheFirst("2026-02-28"), "2026-03-01");
  const b = familyBilling(account({ nextChargeOn: "2026-12-17" }), KIDS, TODAY);
  assert.equal(b.nextCharge?.on, "2027-01-01", "a stray date is moved to the next 1st");
  assert.equal(dayText("2027-01-01"), "1 Jan 2027");
});

test("help with fees is shown honestly: Yusuf, 30% from the Zakat fund, $100 → $70", () => {
  const b = familyBilling(account(), KIDS, TODAY);
  const y = b.lines.find((l) => l.studentId === "s-yusuf")!;
  assert.equal(y.fullCents, 10000);
  assert.equal(y.monthlyCents, 7000);
  assert.deepEqual(y.help, { level: 30, fund: "zakat" });
  assert.equal(helpText(y.help!), "Help with fees: 30% from the Zakat fund");
  assert.equal(`${usd(y.fullCents)} → ${usd(y.monthlyCents)}`, "$100 → $70");
  assert.equal(usd(3360), "$33.60");
});

test("a full scholarship is a scholarship card, never a $0 line; the total and next charge leave it out", () => {
  const b = familyBilling(account(), KIDS, TODAY);
  assert.equal(b.lines.some((l) => l.studentId === "s-maryam"), false);
  assert.equal(b.lines.some((l) => l.monthlyCents === 0), false);
  assert.deepEqual(b.scholarships, [{ studentId: "s-maryam", name: "Maryam", course: b.scholarships[0].course, fund: "zakat" }]);
  assert.equal(b.totalCents, 7000);
  assert.deepEqual(b.nextCharge?.perChild.map((c) => c.studentId), ["s-yusuf"]);
  // A $0 line without a help record is a scholarship too.
  const zero = familyBilling(account({ lines: [YUSUF, { ...MARYAM, help: null }] }), KIDS, TODAY);
  assert.equal(zero.scholarships.length, 1);
});

test("everyone funded: no total, no next charge, no payment method, no notice", () => {
  const b = familyBilling(previewAccount(account(), "all_funded", TODAY), KIDS, TODAY);
  assert.equal(b.allFunded, true);
  assert.equal(b.lines.length, 0);
  assert.equal(b.scholarships.length, 2);
  assert.equal(b.totalCents, 0);
  assert.equal(b.nextCharge, null);
  assert.equal(b.method, null);
  assert.equal(b.notice, null);
  assert.equal(b.history.some((h) => h.kind === "free"), false);
});

test("the free first month: nothing charged until the first 1st after it, shown in the history", () => {
  const free = { from: "2026-11-20", to: "2026-12-20" };
  const b = familyBilling(account({ status: "free_month", nextChargeOn: onTheFirst(free.to), payments: [], freeMonth: free }), KIDS, TODAY);
  assert.equal(b.inFreeMonth, true);
  assert.equal(b.nextCharge?.on, "2027-01-01");
  assert.equal(b.notice?.title, "Your free first month");
  assert.match(b.notice!.body[0], /Nothing is charged until 1 Jan 2027/);
  assert.deepEqual(b.history, [{ kind: "free", id: "free-month", ...free }]);
  // After it ends, it is no longer "in" the free month but stays in the history.
  const later = familyBilling(account({ freeMonth: free }), KIDS, "2026-12-20");
  assert.equal(later.inFreeMonth, false);
  assert.equal(later.history.at(-1)?.kind, "free");
});

test("a failed payment: what happened, and what to do next (pay, change method, talk to us)", () => {
  const b = familyBilling(previewAccount(account(), "past_due", TODAY), KIDS, TODAY);
  assert.equal(b.notice?.tone, "danger");
  assert.match(b.notice!.title, /didn’t go through/);
  assert.deepEqual(
    b.notice!.actions.map((a) => a.href),
    ["/p/billing/pay", "/p/billing/payment-method", "/p/messages/new?topic=billing"],
  );
  assert.equal(b.notice!.actions[0].primary, true);
  assert.ok(b.notice!.body.some((l) => /Classes continue/.test(l)));
});

test("arrears: one earlier month is charged with the new month; more than one goes to the team, never in one charge", () => {
  const one = familyBilling(account({ status: "unpaid", owedMonths: [{ month: "2026-11", amountCents: 7000 }] }), KIDS, TODAY);
  assert.equal(one.owedCents, 7000);
  assert.equal(one.nextCharge?.includesOwed, true);
  assert.equal(one.nextCharge?.totalCents, 14000);
  assert.match(one.notice!.body[1], /charged together with the new month, in one payment of \$140/);

  const two = familyBilling(previewAccount(account(), "unpaid", TODAY), KIDS, TODAY);
  assert.equal(two.owed.length, 2);
  assert.equal(two.owedCents, 14000);
  assert.equal(two.nextCharge?.includesOwed, false);
  assert.equal(two.nextCharge?.totalCents, 7000, "the next 1st charges only the new month");
  assert.match(two.notice!.body[1], /never charge more than one earlier month/);
  assert.equal(two.notice!.actions.some((a) => a.href.startsWith("/p/messages/new")), true);
});

test("history: newest first, refunds counted, with the free month at the end", () => {
  const b = familyBilling(account({ payments: [paid("2026-10"), { ...paid("2026-12"), refundedCents: 2000 }, paid("2026-11")] }), KIDS, TODAY);
  const months = b.history.filter((h) => h.kind === "payment").map((h) => (h.kind === "payment" ? h.month : ""));
  assert.deepEqual(months, ["2026-12", "2026-11", "2026-10"]);
  const dec = b.history[0];
  assert.equal(dec.kind === "payment" && dec.refundedCents, 2000);
  assert.equal(b.history.at(-1)?.kind, "free");
});

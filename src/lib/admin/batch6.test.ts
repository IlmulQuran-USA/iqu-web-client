import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdmin } from "../../data/mock/admin.ts";
import { buildDataset } from "../../data/mock/build.ts";
import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import { familyEmail } from "../server/enroll/messages.ts";
import { billingEmail, bulkOutcome, emailBlockedReason, emailFactsFor, familyEmailFor, linkReminderEmail, receiptEmail, tuitionRows } from "./billing-emails.ts";
import { opFromForm } from "./forms.ts";
import { applyOp, validateOp, type Actor, type Op, type OpBody } from "./ops.ts";

/*
 * Parity batch 6 (family billing emails, live iqu-registration 3.7.22, read 3 Dec 2026; audit gaps 7, 8, 8b, 9):
 * the live subjects and texts of E6/E7, E11 and E12–E15 on the mock data set with a pinned clock, the rules around
 * them (no valid email, all students left, at most 25 families) and the layout parts they add.
 */

const NOW = new Date("2026-12-02T16:00:00Z");
const fresh = (): AdminSnapshot => buildAdmin(buildDataset(NOW), NOW);
const ADMIN: Actor = { name: "Team member", roles: ["admin"] };
let n = 0;
const run = (s: AdminSnapshot, body: OpBody) => {
  const e = validateOp(body, s, ADMIN);
  if (!e) applyOp(s, { ...body, id: `b6-${n++}`, at: NOW.toISOString(), actor: ADMIN.name, roles: ADMIN.roles } as Op);
  return e;
};
const LINK = "https://ilmulquranus.org/billing/test-link";
const facts = (s: AdminSnapshot, status: string) => {
  const b = s.billing.find((x) => x.status === status && x.lines.length)!;
  return emailFactsFor(s, b.familyId, LINK)!;
};

test("E12–E15: the live subject, title, greeting, rows and button of each kind; no hadith, the private line and policies", () => {
  const s = fresh();
  const setup = billingEmail("setup", facts(s, "link_sent"));
  assert.match(setup.subject, /^Action needed: set up \w+'s monthly tuition — Ilm-Ul-Quran USA$/);
  assert.match(setup.text, /^Monthly tuition set-up$/m);
  assert.match(setup.text, /^Assalamu alaikum \w+,$/m);
  assert.match(setup.text, /^Student: .+ \(IQU-\d+\)$/m);
  assert.match(setup.text, /^Course: .+ · \d classes? a week$/m);
  assert.match(setup.text, /^Pay with: US bank account \(recommended\) or card$/m);
  assert.match(setup.text, /^What you need to do\n1\. Press "Set up monthly tuition" below\.\n2\. .+\n3\. That's all/m);
  assert.match(setup.text, /^Set up monthly tuition: https:\/\/ilmulquranus\.org\/billing\/test-link$/m);
  assert.match(setup.text, /^Need help\?\nIf paying online is difficult, or the fee is a burden right now, please talk to us — no child's place is ever affected by cost\.\nEmail: /m);
  assert.match(setup.text, /Jazakum Allahu khayran,\nThe Ilm-Ul-Quran USA team/);
  assert.match(setup.text, /This link is private to your family\. Please do not forward this email\.$/);
  assert.match(setup.text, /Tuition and Refund Policy: https:\/\/ilmulquranus\.org\/legal\/refund/);
  assert.doesNotMatch(setup.text, /Sahih al-Bukhari/, "the billing emails carry no hadith, as live");
  assert.match(setup.html, /<div style="display:none;[^"]*">Add a US bank account or card once\./, "hidden preheader");

  const problem = billingEmail("problem", facts(s, "past_due"));
  assert.match(problem.subject, /^Action needed: \w+'s tuition payment did not go through — Ilm-Ul-Quran USA$/);
  assert.match(problem.text, /^Status: Not paid yet — we will try again automatically$/m);
  assert.match(problem.text, /^Paying with: .+ •••• \d{4}$/m);
  assert.match(problem.text, /If it is still unpaid, it will be charged together with next month's tuition on \d+ \w{3} \d{4}\./);
  assert.match(problem.text, /^Pay or update my card: /m);

  const stopped = billingEmail("stopped", facts(s, "ending"));
  assert.match(stopped.subject, /^Monthly tuition for \w+ has stopped — Ilm-Ul-Quran USA$/);
  assert.match(stopped.text, /^Status: Stopped — nothing more will be charged$/m);
  assert.match(stopped.text, /^See my payments: /m);

  const account = billingEmail("account", facts(s, "active"));
  assert.equal(account.subject, "Your family's billing page — Ilm-Ul-Quran USA");
  assert.match(account.text, /^Next payment: 1 \w{3} \d{4}$/m);
  assert.match(account.text, /^Open my billing page: /m);

  // The kind follows the status, as the message card does.
  assert.equal(familyEmailFor(facts(s, "past_due")).subject, problem.subject);
});

test("E12 setup: free first month, the Zelle line from settings, and the discount rows; a full scholarship never reads $0", () => {
  const s = fresh();
  const f = facts(s, "link_sent");
  f.billing.nextChargeOn = "2027-01-01";
  f.billing.freeMonth = { from: "2026-12-05", to: "2027-01-04" };
  const free = billingEmail("setup", { ...f, zelleEnd: "2026-11-30" });
  assert.match(free.text, /Welcome to Ilm-Ul-Quran USA! The first month of classes is free\./);
  assert.match(free.text, /^First month: Free$/m);
  assert.match(free.text, /^First payment: 1 Jan 2027 \(January tuition\)$/m);
  assert.match(free.text, /^After that: \$\d+ on the 1st of each month$/m);
  assert.match(free.text, /^Your first month is free — nothing is charged before 1 Jan 2027\.$/m);
  assert.match(free.text, /^From 30 Nov 2026, tuition can no longer be sent by Zelle\.$/m);
  assert.doesNotMatch(billingEmail("setup", { ...f, zelleEnd: null }).text, /Zelle/);

  // Zakat support on one child: tuition, "Zakat Fund support −$x", then the payment.
  const siddiqui = emailFactsFor(s, "f-siddiqui", LINK)!;
  assert.deepEqual(tuitionRows(siddiqui.billing), [
    ["Monthly tuition", "$148"],
    ["Zakat Fund support", "−$78"],
    ["Your monthly payment", "$70"],
  ]);
  // Every child fully funded: "Covered by a scholarship", never a $0 line or "After that: $0".
  const covered = s.billing.find((b) => b.lines.length && b.lines.every((l) => l.monthlyCents === 0))!;
  const e = billingEmail("setup", emailFactsFor(s, covered.familyId, LINK)!);
  assert.match(e.text, /^Monthly tuition: Covered by a scholarship$/m);
  assert.doesNotMatch(e.text, /\$0\b/);
});

test("E6/E7 link reminders and the E11 receipt follow the live text", () => {
  const s = fresh();
  const f = facts(s, "link_sent");
  f.billing.nextChargeOn = "2027-01-01";
  const three = linkReminderEmail(f, false);
  const seven = linkReminderEmail(f, true);
  assert.match(three.subject, /^Reminder: one step left for \w+'s monthly tuition — Ilm-Ul-Quran USA$/);
  assert.match(seven.subject, /^Reminder: please set up \w+'s monthly tuition — Ilm-Ul-Quran USA$/);
  assert.match(three.text, /^One step left$/m);
  assert.match(seven.text, /^A gentle reminder$/m);
  assert.match(three.text, /It only takes about 2 minutes, and there is just one step left\./);
  assert.match(three.text, /^First payment: 1 Jan 2027$/m);
  assert.doesNotMatch(three.text, /you can ignore this message/);
  assert.match(seven.text, /If you have already done this, thank you — you can ignore this message\./);

  const a = emailFactsFor(s, "f-karim", LINK)!;
  a.billing.nextChargeOn = "2027-01-01";
  const r = receiptEmail(a, { payment: { month: "2026-11", amountCents: 4000, on: "2026-11-01T09:00:00Z" }, receiptNo: "IQU-R-0042", invoiceUrl: "https://invoice.stripe.com/i/test", today: "2026-12-02" });
  assert.equal(r.subject, "Receipt — Farhana's November tuition, $40");
  assert.match(r.text, /^Payment received\n\$40 paid\n1 Nov 2026 · .+ •••• \d{4}$/m);
  assert.match(r.text, /JazakAllahu khayran — we received the November tuition payment for Farhana\. Here is your receipt\./);
  assert.match(r.text, /^Receipt no\.: IQU-R-0042$/m);
  assert.match(r.text, /^Tuition period: 1 Nov – 30 Nov 2026$/m);
  assert.match(r.text, /^Total paid: \$40$/m);
  assert.match(r.text, /^Next payment: \$40 on 1 Jan 2027\.$/m);
  assert.match(r.text, /^View invoice: https:\/\/invoice\.stripe\.com\/i\/test\nOpen your billing page: /m);
  assert.match(r.text, /This is a receipt for tuition\. It is not a donation receipt\.$/);
  assert.match(r.html, /<title>Ilm-Ul-Quran USA<\/title>/, "no title row: the amount is the headline");
  // Earlier months paid by the same payment are listed and added to the total.
  const withEarlier = receiptEmail(a, { payment: { month: "2026-11", amountCents: 4000, on: "2026-11-01T09:00:00Z" }, receiptNo: "R1", invoiceUrl: null, earlier: [{ month: "2026-10", amountCents: 4000 }], today: "2026-12-02" });
  assert.match(withEarlier.text, /^Earlier month: October 2026: \$40\nTotal paid: \$80$/m);
  assert.match(withEarlier.subject, /, \$80$/);
});

test("the enrolment emails keep their layout: the hadith, the help line and no billing footer", () => {
  const e = familyEmail("card", { id: 7, firstName: "Amina", lastName: "Siddiqui", email: "amina@example.com", program: "monthly" } as Parameters<typeof familyEmail>[1]);
  assert.match(e.text, /Sahih al-Bukhari 5027/);
  assert.doesNotMatch(e.text, /This link is private to your family|The Ilm-Ul-Quran USA team|Tuition and Refund Policy/);
});

test("gap 8: Send email needs a valid address; gap 8b: Send email to selected, at most 25, each family once, with the live reasons", () => {
  const s = fresh();
  assert.equal(emailBlockedReason("amina@example.com"), null);
  for (const bad of [null, "", "amina", "amina@", "amina @example.com"]) assert.equal(emailBlockedReason(bad), "This family has no valid email address.");

  const fam = s.families.find((f) => f.id === "f-12")!;
  fam.email = "not an email";
  assert.equal(run(s, { k: "fam.link", familyId: "f-12", channel: "email" }), "This family has no valid email address.");
  assert.equal(run(s, { k: "fam.link", familyId: "f-12", channel: "whatsapp" }), null, "WhatsApp still works");

  assert.equal(validateOp({ k: "fam.bulkEmail", familyIds: [] }, s, ADMIN), "Nothing was selected.");
  const many = s.billing.slice(0, 26).map((b) => b.familyId);
  assert.equal(validateOp({ k: "fam.bulkEmail", familyIds: many }, s, ADMIN), "Please choose at most 25 families at a time. Nothing was sent.");
  assert.equal(validateOp({ k: "fam.bulkEmail", familyIds: [...many.slice(0, 25), many[0]] }, s, ADMIN), null, "a family ticked twice counts once");

  // One family left entirely: not sent, with the live reason.
  const leftFam = s.billing.find((b) => b.status === "active" && b.lines.length === 1 && b.familyId !== "f-12")!;
  const r = s.registrations.find((x) => x.studentId === leftFam.lines[0].studentId)!;
  r.leftAt = "2026-11-20";
  assert.equal(bulkOutcome(s, leftFam.familyId).text, "Not sent — every student in this family is marked Left or Archived.");
  assert.equal(bulkOutcome(s, "f-12").text, "Not sent — This family has no valid email address.");
  assert.equal(bulkOutcome(s, "f-nope").text, "Not sent — billing record not found.");
  const empty = s.billing.find((b) => !b.lines.length)!;
  assert.equal(bulkOutcome(s, empty.familyId).text, "Not sent — no students are on this billing record.");
  const ok = bulkOutcome(s, "f-20");
  assert.equal(ok.sent, true);
  assert.match(ok.text, /^Sent to .+@example\.com\.$/);

  const form = new FormData();
  form.set("k", "fam.bulkEmail");
  for (const id of ["f-20", "f-12", leftFam.familyId, "f-20"]) form.append("family", id);
  const body = opFromForm(form)!;
  assert.equal(run(s, body), null);
  const f20 = s.billing.find((b) => b.familyId === "f-20")!;
  assert.equal(f20.status, "link_sent");
  assert.ok(s.familyAdmin.find((x) => x.familyId === "f-20")?.linkEmailedAt, "the email time is recorded");
  const logged = s.audit.filter((a) => a.action === "fam.bulkEmail");
  assert.equal(logged.length, 3, "one entry per family, each once");
  assert.match(logged.find((a) => a.entityId === "f-20")!.after!, /^bulk email: Action needed: set up \w+'s monthly tuition/);
  assert.match(logged.find((a) => a.entityId === "f-12")!.after!, /no valid email address/);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateRawSync } from "node:zlib";
import { buildAdmin } from "../../data/mock/admin.ts";
import { createMockAdmin, memoryStore } from "../../data/mock/admin-repo.ts";
import { buildDataset } from "../../data/mock/build.ts";
import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import { parseCsv } from "../server/import/csv.ts";
import { toCsv, toXlsx } from "./export.ts";
import { dollarsToCents, opFromForm, reasonOf } from "./forms.ts";
import { applyOp, BILLING_ADMIN_ONLY, billingOf, MONEY_OPS, nextMonth, subscribed, validateOp, type Actor, type Op, type OpBody } from "./ops.ts";
import { billingPill, billingTable, couponsTable, exportRows, queryTable, registrationsTable } from "./tables.ts";

/* Portal Batch 2: the admin rules (owner, 27 Nov 2026) and the export/filter contract. */

const NOW = new Date("2026-11-28T00:30:00Z");
const fresh = (): AdminSnapshot => buildAdmin(buildDataset(NOW), NOW);
const BILLING_ADMIN: Actor = { name: "Preview Admin", roles: ["admin", "billing_admin"] };
const ADMIN: Actor = { name: "Team member", roles: ["admin"] };
let n = 0;
const op = (body: OpBody, actor: Actor = BILLING_ADMIN): Op => ({ ...body, id: `t${n++}`, at: NOW.toISOString(), actor: actor.name, roles: actor.roles }) as Op;
const run = (s: AdminSnapshot, body: OpBody, actor: Actor = BILLING_ADMIN) => {
  const e = validateOp(body, s, actor);
  if (!e) applyOp(s, op(body, actor));
  return e;
};
const paidPayment = (s: AdminSnapshot) => {
  const b = s.billing.find((x) => x.payments.some((p) => p.status === "paid" && p.amountCents > 0))!;
  return { b, p: b.payments.find((p) => p.status === "paid" && p.amountCents > 0)! };
};

/* ── Refunds and waivers: billing admins only ───────────────────────── */

test("a refund needs the billing admin role, a listed reason, and an amount within what is left; it is logged with both", () => {
  const s = fresh();
  const { b, p } = paidPayment(s);
  const body: OpBody = { k: "fam.refund", familyId: b.familyId, paymentId: p.id, cents: 500, reason: "Class not held" };
  assert.equal(validateOp(body, s, ADMIN), BILLING_ADMIN_ONLY);
  assert.match(validateOp({ ...body, reason: "" }, s, BILLING_ADMIN)!, /reason/);
  assert.match(validateOp({ ...body, reason: "Because" }, s, BILLING_ADMIN)!, /Choose a refund reason/);
  assert.match(validateOp({ ...body, cents: p.amountCents + 1 }, s, BILLING_ADMIN)!, /At most/);
  assert.equal(run(s, body), null);
  assert.equal(s.billing.find((x) => x.familyId === b.familyId)!.payments.find((x) => x.id === p.id)!.refundedCents, 500);
  const entry = s.audit[0];
  assert.equal(entry.action, "fam.refund");
  assert.equal(entry.amountCents, 500);
  assert.equal(entry.reason, "Class not held");
  assert.deepEqual(entry.actorRoles, ["admin", "billing_admin"]);
  // Refunding the rest is allowed; more is not.
  assert.match(validateOp({ ...body, cents: p.amountCents - 499 }, s, BILLING_ADMIN)!, /At most/);
});

test("a waiver is for billing admins only and needs a reason", () => {
  const s = fresh();
  const b = s.billing.find((x) => x.owedMonths.length)!;
  const body: OpBody = { k: "fam.waive", familyId: b.familyId, month: b.owedMonths[0].month, reason: "Family hardship, agreed by the team" };
  assert.equal(validateOp(body, s, ADMIN), BILLING_ADMIN_ONLY);
  assert.match(validateOp({ ...body, reason: " " }, s, BILLING_ADMIN)!, /reason/);
  assert.equal(run(s, body), null);
  assert.equal(s.billing.find((x) => x.familyId === b.familyId)!.owedMonths.some((m) => m.month === body.month), false);
});

/* ── Every money action needs a reason and is logged ─────────────────── */

test("every money action refuses an empty reason, for every admin", () => {
  const s = fresh();
  const r = s.registrations.find((x) => x.agreedFeeCents !== null && x.agreedFeeCents > 0 && x.agreedFeeFund)!;
  const b = s.billing.find((x) => x.status === "active" && x.familyId !== "f-siddiqui")!;
  const samples: OpBody[] = [
    { k: "reg.agreedFee", ref: r.reference, cents: 5000, fund: "zakat", reason: "" },
    { k: "reg.fund", ref: r.reference, fund: r.agreedFeeFund === "zakat" ? "special" : "zakat", reason: "" },
    { k: "reg.existing", ref: r.reference, value: true, reason: "" },
    { k: "fam.billing", familyId: b.familyId, action: "stop", reason: "" },
    { k: "fam.left", ref: r.reference, reason: "" },
  ];
  for (const body of samples) {
    assert.ok(MONEY_OPS.has(body.k), body.k);
    assert.match(validateOp(body, s, BILLING_ADMIN) ?? "", /reason/, body.k);
  }
});

test("a reduced fee needs a fund, and the agreed fee is logged in cents with its reason", () => {
  const s = fresh();
  // Before Stripe bills and with no coupon: the live rules lock the fee otherwise (batch5.test.ts).
  const r = s.registrations.find((x) => x.program === "monthly" && x.courseId && x.agreedFeeCents === null && !x.couponCode && !x.archived && !subscribed(billingOf(s, x.familyId)))!;
  assert.match(validateOp({ k: "reg.agreedFee", ref: r.reference, cents: 1000, fund: null, reason: "Help agreed with the family" }, s, ADMIN)!, /fund/);
  assert.match(validateOp({ k: "reg.agreedFee", ref: r.reference, cents: Number.NaN, fund: "zakat", reason: "Help agreed with the family" }, s, ADMIN)!, /agreed monthly fee/);
  assert.equal(run(s, { k: "reg.agreedFee", ref: r.reference, cents: 1000, fund: "zakat", reason: "Help agreed with the family" }, ADMIN), null);
  assert.equal(s.audit[0].amountCents, 1000);
  assert.equal(s.audit[0].reason, "Help agreed with the family");
});

/* ── Fund change: new months only; past ledger rows never rewritten ──── */

test("changing a fee's fund applies from the next month, keeps every past ledger row, and is audited", () => {
  const s = fresh();
  const r = s.registrations.find((x) => x.agreedFeeFund && s.ledger.some((l) => l.reference === x.reference))!;
  const before = structuredClone(s.ledger.filter((l) => l.reference === r.reference));
  const to = r.agreedFeeFund === "zakat" ? "special" : "zakat";
  assert.equal(run(s, { k: "reg.fund", ref: r.reference, fund: to, reason: "Donor asked for Special" }), null);
  assert.deepEqual(s.ledger.filter((l) => l.reference === r.reference), before);
  const after = s.registrations.find((x) => x.reference === r.reference)!;
  assert.equal(after.agreedFeeFund, to);
  assert.equal(after.fundFrom, nextMonth(NOW.toISOString()));
  assert.equal(s.audit[0].action, "reg.fund");
  assert.match(s.audit[0].after ?? "", new RegExp(`${to} from ${after.fundFrom}`));
  // A later backfill writes only missing months; it never recalculates.
  run(s, { k: "ledger.backfill" });
  assert.deepEqual(
    s.ledger.filter((l) => l.reference === r.reference && l.month < after.fundFrom!),
    before.filter((l) => l.month < after.fundFrom!),
  );
});

/* ── Billing day, archive, delete, coupons, billing links ─────────────── */

test("the billing day stays the 1st (K1): settings refuse to change it; first charges are always on a 1st", () => {
  const s = fresh();
  assert.match(validateOp({ k: "settings", patch: { billingDay: 15 }, reason: "test" }, s, BILLING_ADMIN)!, /1st/);
  const r = s.registrations.find((x) => x.program === "monthly" && x.courseId && !x.archived)!;
  assert.match(validateOp({ k: "billing.create", refs: [r.reference], firstCharge: "2027-01-15", send: "email" }, s, ADMIN)!, /1st/);
  assert.equal(validateOp({ k: "billing.create", refs: [r.reference], firstCharge: "2027-01-01", send: "email" }, s, ADMIN), null);
  assert.match(validateOp({ k: "billing.create", refs: Array(26).fill(r.reference), firstCharge: "2027-01-01", send: "email" }, s, ADMIN)!, /25/);
});

test("archive waits for billing to stop; delete needs the typed name and is refused with history", () => {
  const s = fresh();
  const r = s.registrations.find((x) => x.familyId === "f-siddiqui")!;
  assert.match(validateOp({ k: "reg.archive", ref: r.reference, archived: true }, s, ADMIN)!, /Stop billing/);
  assert.match(validateOp({ k: "reg.delete", ref: r.reference, typedName: "wrong" }, s, ADMIN)!, /full name/);
  assert.match(validateOp({ k: "reg.delete", ref: r.reference, typedName: `${r.firstName} ${r.lastName}` }, s, ADMIN)!, /history|ledger/);
});

test("coupon codes follow the live format (six random characters) and the live limits", () => {
  const s = fresh();
  for (const c of s.coupons) assert.match(c.code, /^[A-Z]{3}-\d{6}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}-F?\d+$/);
  const good: OpBody = { k: "coupon.create", code: "QAD-261127-ABCDEF-20", occasion: "Test", description: "", courseKey: "qaidah", type: "percent", value: 20, maxUses: 10, expiresOn: "2027-01-31" };
  assert.equal(validateOp(good, s, ADMIN), null);
  assert.match(validateOp({ ...good, code: "QAD-261127-ABCD-20" }, s, ADMIN)!, /six/);
  assert.match(validateOp({ ...good, value: 120 }, s, ADMIN)!, /100/);
  assert.match(validateOp({ ...good, expiresOn: "2025-01-01" }, s, ADMIN)!, /past/);
  assert.match(validateOp({ ...good, occasion: "" }, s, ADMIN)!, /occasion/);
});

test("non-admins can never act", () => {
  const s = fresh();
  assert.match(validateOp({ k: "donations.sync" }, s, { name: "Amina", roles: ["parent"] })!, /admins/);
});

/* ── The session store: changes persist for the signed-in session ────── */

test("an applied op persists in the session store and shows in the next snapshot and the audit log", async () => {
  const store = memoryStore();
  const repo = createMockAdmin(() => ({ data: buildDataset(NOW), now: NOW }), store);
  const s0 = await repo.snapshot();
  const r = s0.registrations.find((x) => x.status === "pending")!;
  const result = await repo.apply({ k: "reg.status", ref: r.reference, status: "contacted" }, ADMIN);
  assert.equal(result.ok, true);
  assert.equal(store.ops.length, 1);
  const s1 = await repo.snapshot();
  assert.equal(s1.registrations.find((x) => x.reference === r.reference)!.status, "contacted");
  assert.equal(s1.audit[0].entityId, r.reference);
  const refused = await repo.apply({ k: "fam.refund", familyId: "f-siddiqui", paymentId: "x", cents: 1, reason: "Class not held" }, ADMIN);
  assert.deepEqual(refused, { ok: false, error: BILLING_ADMIN_ONLY });
  assert.equal(store.ops.length, 1, "a refused op is never kept");
});

/* ── Exports follow the visible filters ───────────────────────────────── */

test("an export holds exactly the filtered rows, in the same order, without paging", () => {
  const s = fresh();
  for (const [def, params] of [
    [registrationsTable, { program: "monthly", status: "enrolled", sort: "student", dir: "asc", size: "10", page: "2" }],
    [billingTable, { pill: "problem" }],
    [couponsTable, { state: "active", q: "QAD" }],
  ] as const) {
    const all = queryTable(def as never, s, params as never, { paged: false });
    const exp = exportRows(def as never, s, params as never);
    assert.equal(exp.rows.length, all.total, def.key);
    assert.deepEqual(exp.rows.map((r) => r[0]), all.rows.map((r) => (def as typeof registrationsTable).columns[0].value(r as never, s)), def.key);
    const unfiltered = exportRows(def as never, s, {});
    assert.ok(unfiltered.rows.length >= exp.rows.length);
  }
  // Paging never limits an export.
  const paged = queryTable(registrationsTable, s, { size: "10" });
  assert.equal(paged.rows.length, 10);
  assert.equal(exportRows(registrationsTable, s, { size: "10" }).rows.length, paged.total);
});

test("billing pills: course missing, not set up, problems, full scholarship not billed", () => {
  const s = fresh();
  const rows = billingTable.rows(s, {});
  const pills = new Set(rows.map(billingPill));
  for (const p of ["needs_course", "not_set_up", "link_sent", "active", "problem", "not_billed"]) assert.ok(pills.has(p as never), p);
  const maryam = rows.find((x) => x.r.studentId === "s-maryam")!;
  assert.equal(billingPill(maryam), "not_billed");
});

test("CSV export: BOM, formula guard on phones and names, parses back; XLSX is a valid zip", () => {
  const csv = toCsv(["Name", "WhatsApp"], [["=HYPERLINK(1)", "+1 (214) 555-0123"]]);
  assert.ok(csv.startsWith("﻿"));
  const back = parseCsv(csv);
  assert.deepEqual(back[1][1], ["'=HYPERLINK(1)", "'+1 (214) 555-0123"]);
  const x = toXlsx(["A"], [["b"], [3]]);
  assert.equal(x[0], 0x50);
  assert.equal(x[1], 0x4b);
});

/* ── Forms ───────────────────────────────────────────────────────────── */

test("dollars become integer cents; reasons combine a code and words", () => {
  assert.equal(dollarsToCents("$70.50"), 7050);
  assert.equal(dollarsToCents("70"), 7000);
  assert.equal(dollarsToCents("1,250.5"), 125050);
  assert.equal(dollarsToCents(""), null);
  assert.ok(Number.isNaN(dollarsToCents("7.505")!));
  const f = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null, getAll: (k: string) => (o[k] ? [o[k]] : []) });
  assert.equal(reasonOf(f({ reasonCode: "Other", reason: "Paid twice by bank" })), "Other: Paid twice by bank");
  assert.equal(reasonOf(f({ reasonCode: "Other" })), "");
  assert.equal(reasonOf(f({ reasonCode: "Charged twice" })), "Charged twice");
  assert.deepEqual(opFromForm(f({ k: "fam.refund", familyId: "f-1", paymentId: "p", amount: "12.50", reasonCode: "Charged twice" })), {
    k: "fam.refund",
    familyId: "f-1",
    paymentId: "p",
    cents: 1250,
    reason: "Charged twice",
  });
});

test("the session cookie format round-trips, and an edited or unsigned cookie is ignored", async () => {
  const { encodeOps, decodeOps, deliveredOnly } = await import("./op-codec.ts");
  const ops = [op({ k: "donations.sync" })];
  const chunks = encodeOps(ops, "test-secret");
  assert.deepEqual(decodeOps(chunks, "test-secret"), ops);
  assert.deepEqual(decodeOps(chunks, "another-secret"), [], "signed by another key");
  const tampered = chunks.join("").replace(/^./, (c) => (c === "A" ? "B" : "A"));
  assert.deepEqual(decodeOps([tampered], "test-secret"), [], "edited");
  assert.deepEqual(decodeOps([chunks.join("").split("~")[0]], "test-secret"), [], "unsigned");
  assert.ok(inflateRawSync);
  // Sign-out keeps only what was sent to another person.
  const kept = deliveredOnly([op({ k: "donations.sync" }), op({ k: "message.reply", threadId: "th-1", text: "Salam" }), { ...op({ k: "donations.sync" }), k: "parent.message" } as never]);
  assert.deepEqual(kept.map((o) => o.k), ["message.reply", "parent.message"]);
});

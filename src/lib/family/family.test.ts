import assert from "node:assert/strict";
import { test } from "node:test";
import type { Op } from "../admin/ops.ts";
import { memoryStore } from "../../data/mock/admin-repo.ts";
import { createMockEnrollment } from "../../data/mock/enrollment.ts";
import { createMockSource } from "../../data/mock/index.ts";
import { decideAccess } from "../auth/access.ts";
import { deliveredOnly } from "../admin/op-codec.ts";
import { draftSchema } from "../enroll/draft-schema.ts";
import { emptyDraft, type Draft } from "../enroll/schema.ts";
import { DRAFT_KEY, SEED_KEY } from "../enroll/keys.ts";
import { ENROLL_MONTHLY_DRAFT_KEY, ENROLL_SEED_KEY, siblingSeed } from "./sibling.ts";
import { confirmLinkClaims, signLink, verifyLink } from "./signed-link.ts";
import { childOf } from "./view.ts";

/*
 * Portal Batch 3: the family area's guards and routing. parent@ (the
 * Siddiqui family) can never see student@'s (the Karim family) or any other
 * family's data; a parent's message reaches the admin and the reply comes
 * back; the sibling pre-fill fits /enroll's draft; signed links hold.
 */

const NOW = new Date("2026-12-02T15:00:00Z");
const source = () => {
  const store = memoryStore();
  return { store, src: createMockSource(() => NOW, store) };
};
const AMINA = { name: "Amina Siddiqui", familyId: "f-siddiqui" };
const FARHANA = { name: "Farhana Karim", familyId: "f-karim" };
const ADMIN = { name: "Preview Admin", roles: ["admin", "billing_admin"] as const };

/* ── Role guards: one family's slice, nothing else ───────────────────── */

test("parent@'s view holds only the Siddiqui family: their children, classes, billing, messages and weeks", async () => {
  const { src } = source();
  const v = (await src.family.view("f-siddiqui"))!;
  const own = new Set(v.children.map((c) => c.id));
  assert.deepEqual([...own].sort(), ["s-maryam", "s-yusuf"]);
  assert.ok(v.children.every((c) => c.familyId === "f-siddiqui"));
  assert.ok(v.sessions.length > 0 && v.sessions.every((s) => own.has(s.studentId)));
  assert.equal(v.billing?.familyId, "f-siddiqui");
  assert.ok(v.threads.every((t) => t.familyId === "f-siddiqui"));
  assert.ok(v.confirmations.every((c) => c.familyId === "f-siddiqui"));
  const text = JSON.stringify(v);
  for (const other of ["f-karim", "s-farhana", "Farhana"]) assert.equal(text.includes(other), false, `no ${other} in parent@'s view`);
});

test("parents never see the Zoom minutes: no overlap on any class in the view", async () => {
  const { src } = source();
  const v = (await src.family.view("f-siddiqui"))!;
  assert.ok(v.sessions.every((s) => !("overlapMinutes" in s)));
  assert.equal(JSON.stringify(v).includes("overlapMinutes"), false);
  assert.equal(JSON.stringify(v).includes("presence"), false, "nor when each side was in the meeting");
});

test("a child page for someone else's child is a 404 (childOf returns null)", async () => {
  const { src } = source();
  const v = (await src.family.view("f-siddiqui"))!;
  assert.equal(childOf(v, "s-yusuf")?.firstName, "Yusuf");
  assert.equal(childOf(v, "s-farhana"), null);
  assert.equal(childOf(v, "not-a-child"), null);
});

test("student@'s family is separate: it holds none of the Siddiquis' data", async () => {
  const { src } = source();
  const v = (await src.family.view("f-karim"))!;
  assert.deepEqual(v.children.map((c) => c.id), ["s-farhana"]);
  const text = JSON.stringify(v);
  for (const other of ["f-siddiqui", "s-yusuf", "s-maryam"]) assert.equal(text.includes(other), false, `no ${other} in the Karim view`);
});

test("every change is refused for another family, even with a hand-made form", async () => {
  const { src, store } = source();
  const forKarim = await src.family.apply({ k: "parent.message", familyId: "f-karim", subject: "Hi", text: "Hello", studentId: null }, AMINA);
  assert.deepEqual(forKarim, { ok: false, error: "This belongs to another family." });
  const otherChild = await src.family.apply({ k: "parent.message", familyId: "f-siddiqui", subject: "Hi", text: "Hello", studentId: "s-farhana" }, AMINA);
  assert.equal(otherChild.ok, false);
  const noFamily = await src.family.apply({ k: "parent.read", familyId: "f-siddiqui", noticeIds: [] }, { name: "x", familyId: null });
  assert.equal(noFamily.ok, false);
  // A reply into the Karim family's conversation.
  const theirs = await src.family.apply({ k: "parent.message", familyId: "f-karim", subject: "Ramadan timings", text: "Will times change?", studentId: null }, FARHANA);
  assert.ok(theirs.ok);
  const reply = await src.family.apply({ k: "parent.reply", familyId: "f-siddiqui", threadId: `th-p-${theirs.ok ? theirs.id : ""}`, text: "Reading your thread" }, AMINA);
  assert.deepEqual(reply, { ok: false, error: "This conversation is not available." });
  assert.equal(store.ops.length, 1, "only Farhana's own message was kept");
  // And the Karim message never shows in the Siddiqui view.
  const v = (await src.family.view("f-siddiqui"))!;
  assert.equal(v.threads.some((t) => t.subject === "Ramadan timings"), false);
});

test("the access rules: the signed-out confirmation page, the retired preview, other areas", () => {
  assert.deepEqual(decideAccess({ pathname: "/p/confirm/2026-W48", enabled: true, session: null }), { action: "next" });
  assert.deepEqual(decideAccess({ pathname: "/p/confirm/2026-W48", enabled: false, session: null }), { action: "notFound" });
  assert.deepEqual(decideAccess({ pathname: "/p/confirm/2026-W48/x", enabled: true, session: null }).action, "redirect", "only the page itself is open");
  assert.deepEqual(decideAccess({ pathname: "/p/billing", enabled: true, session: null }), { action: "redirect", to: "/login?next=%2Fp%2Fbilling" });
  assert.deepEqual(decideAccess({ pathname: "/p/billing", enabled: true, session: { roles: ["student"] } }), { action: "redirect", to: "/s/overview" });
  assert.deepEqual(decideAccess({ pathname: "/s/overview", enabled: true, session: { roles: ["parent"] } }), { action: "redirect", to: "/p/overview" });
  assert.deepEqual(decideAccess({ pathname: "/preview/parent-dashboard", enabled: true, session: null }), { action: "redirect", to: "/p/overview" });
  assert.deepEqual(decideAccess({ pathname: "/preview/parent-dashboard/all", enabled: true, session: null }), { action: "redirect", to: "/p/overview" });
  assert.deepEqual(decideAccess({ pathname: "/preview/parent-dashboard", enabled: false, session: null }), { action: "notFound" }, "production stays 404");
});

/* ── Mock data the owner asked for ───────────────────────────────────── */

test("parent@'s billing: Yusuf 30% Zakat help ($100 → $70), Maryam fully funded", async () => {
  const { src } = source();
  const b = (await src.family.view("f-siddiqui"))!.billing!;
  const yusuf = b.lines.find((l) => l.studentId === "s-yusuf")!;
  assert.deepEqual(yusuf.help, { level: 30, fund: "zakat" });
  assert.equal(yusuf.fullCents, 10000);
  assert.equal(yusuf.monthlyCents, 7000);
  const maryam = b.lines.find((l) => l.studentId === "s-maryam")!;
  assert.equal(maryam.help?.level, "full");
  assert.equal(maryam.monthlyCents, 0);
});

/* ── Messages go to the admin; the reply comes back ──────────────────── */

test("a parent's message appears in the admin's inbox for that family; the admin's reply appears for the family", async () => {
  const { src } = source();
  const sent = await src.family.apply({ k: "parent.message", familyId: "f-siddiqui", subject: "Yusuf: Eid holiday", text: "Will there be classes on Eid?", studentId: "s-yusuf" }, AMINA);
  assert.ok(sent.ok);
  const threadId = `th-p-${sent.ok ? sent.id : ""}`;
  const snap = await src.admin.snapshot();
  const t = snap.threads.find((x) => x.id === threadId)!;
  assert.equal(t.familyId, "f-siddiqui");
  assert.equal(t.subject, "Yusuf: Eid holiday", "the child is named once");
  const other = await src.family.apply({ k: "parent.message", familyId: "f-siddiqui", subject: "Homework", text: "A question", studentId: "s-maryam" }, AMINA);
  assert.equal((await src.admin.snapshot()).threads.find((x) => x.id === `th-p-${other.ok ? other.id : ""}`)?.subject, "Maryam: Homework");
  assert.equal(t.messages[0].from, "parent");
  assert.equal(t.readUpTo, null, "new for the team");

  const reply = await src.admin.apply({ k: "message.reply", threadId, text: "No classes on Eid day. Eid Mubarak!" }, { ...ADMIN, roles: [...ADMIN.roles] });
  assert.ok(reply.ok);
  const v = (await src.family.view("f-siddiqui"))!;
  const mine = v.threads.find((x) => x.id === threadId)!;
  assert.equal(mine.messages.at(-1)?.from, "admin");
  const notice = v.notices.find((n) => n.kind === "message" && n.href === `/p/messages/${threadId}`);
  assert.ok(notice && !notice.read, "the reply is a new notice");

  // Marking it read keeps it read for the session.
  assert.ok((await src.family.apply({ k: "parent.read", familyId: "f-siddiqui", noticeIds: [notice.id] }, AMINA)).ok);
  assert.equal((await src.family.view("f-siddiqui"))!.notices.find((n) => n.id === notice.id)?.read, true);
});

test("sign-out keeps what was delivered to the team (messages, replies, answers) and drops the rest", () => {
  const base = { at: NOW.toISOString(), actor: "x", roles: ["parent"] };
  const ops = [
    { ...base, id: "1", k: "parent.message", familyId: "f-siddiqui", subject: "s", text: "t", studentId: null },
    { ...base, id: "2", k: "parent.reply", familyId: "f-siddiqui", threadId: "th-1", text: "t" },
    { ...base, id: "3", k: "parent.confirm", familyId: "f-siddiqui", week: "2026-W48", ok: true, comment: "" },
    { ...base, id: "4", k: "parent.read", familyId: "f-siddiqui", noticeIds: [] },
    { ...base, id: "5", k: "parent.profile", familyId: "f-siddiqui", guardianName: "A", phone: "1234567", zone: "America/Chicago", notify: {} },
    { ...base, id: "6", k: "message.reply", threadId: "th-1", text: "t", roles: ["admin"] },
  ] as unknown as Op[];
  assert.deepEqual(deliveredOnly(ops).map((o) => (o as unknown as { id: string }).id), ["1", "2", "3", "6"]);
});

/* ── The weekly confirmation ─────────────────────────────────────────── */

test("a week is answered once, by its own family; 'something's wrong' needs a note", async () => {
  const { src } = source();
  const v = (await src.family.view("f-siddiqui"))!;
  const open = v.confirmations.find((c) => !c.answer);
  assert.ok(open, "the mock has an unanswered week for parent@");
  assert.equal((await src.family.apply({ k: "parent.confirm", familyId: "f-siddiqui", week: open.week, ok: true, comment: "" }, FARHANA)).ok, false, "another family cannot answer it");
  assert.equal((await src.family.apply({ k: "parent.confirm", familyId: "f-siddiqui", week: open.week, ok: false, comment: "" }, AMINA)).ok, false);
  assert.ok((await src.family.apply({ k: "parent.confirm", familyId: "f-siddiqui", week: open.week, ok: false, comment: "Tuesday was cut short" }, AMINA)).ok);
  const after = (await src.family.confirmation("f-siddiqui", open.week))!;
  assert.equal(after.answer?.ok, false);
  assert.equal(after.answer?.comment, "Tuesday was cut short");
  assert.ok(after.classes.every((k) => !("overlapMinutes" in k)));
  assert.deepEqual(await src.family.apply({ k: "parent.confirm", familyId: "f-siddiqui", week: open.week, ok: true, comment: "" }, AMINA), { ok: false, error: "You already answered for this week. Thank you." });
});

test("signed links: only the family, purpose and week they were made for, for 14 days", async () => {
  const secret = "dummy-link-secret-for-tests-0123456789";
  const now = NOW.getTime();
  const token = await signLink(confirmLinkClaims("f-siddiqui", "2026-W48", now), secret);
  const ok = await verifyLink(token, "week-confirm", secret, now, "2026-W48");
  assert.ok(ok.ok && ok.claims.f === "f-siddiqui");
  assert.deepEqual(await verifyLink(token, "week-confirm", secret, now + 15 * 86_400_000, "2026-W48"), { ok: false, reason: "expired" });
  assert.deepEqual(await verifyLink(token, "billing", secret, now), { ok: false, reason: "invalid" }, "another purpose");
  assert.deepEqual(await verifyLink(token, "week-confirm", secret, now, "2026-W47"), { ok: false, reason: "invalid" }, "another week");
  assert.deepEqual(await verifyLink(token, "week-confirm", "another-secret-of-enough-length-000000", now, "2026-W48"), { ok: false, reason: "invalid" });
  const [body, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), f: "f-karim" })).toString("base64url");
  assert.deepEqual(await verifyLink(`${forged}.${sig}`, "week-confirm", secret, now, "2026-W48"), { ok: false, reason: "invalid" }, "a changed family");
  assert.deepEqual(await verifyLink("", "week-confirm", secret, now), { ok: false, reason: "invalid" });
  assert.deepEqual(await verifyLink(null, "week-confirm", secret, now), { ok: false, reason: "invalid" });
});

/* ── Enroll another child ────────────────────────────────────────────── */

test("the sibling pre-fill fits /enroll's draft, and that family's email goes to the team's review", async () => {
  const { src } = source();
  const v = (await src.family.view("f-siddiqui"))!;
  const seed = siblingSeed(v.family, v.profile);
  assert.equal(seed.email, v.family.email);
  assert.equal(seed.guardianName, v.profile.guardianName);
  assert.equal(seed.timeZone, v.profile.zone);
  assert.equal(seed.who, "child");
  // The same merge EnrollFlow does with the seed (src/components/enroll/EnrollFlow.tsx).
  const merged = draftSchema.safeParse({ ...emptyDraft("monthly", "0123456789abcdef0123"), ...seed });
  assert.ok(merged.success, JSON.stringify(merged.error?.issues));
  assert.match(seed.phone, /^\(\d{3}\) \d{3}-\d{4}$|^\+/);
  // The portal writes /enroll’s own keys (a copy, so /enroll’s bundle stays whole).
  assert.equal(ENROLL_SEED_KEY, SEED_KEY);
  assert.equal(ENROLL_MONTHLY_DRAFT_KEY, DRAFT_KEY("monthly"));

  const draft: Draft = {
    ...merged.data!,
    firstName: "Zainab",
    lastName: "Siddiqui",
    dob: "2018-05-02",
    origin: "PK",
    languages: ["english"],
    existing: "no",
    courseId: "noorani-qaidah",
    quranLevel: "no_letters",
    teacherPref: "female",
    daysPerWeek: 3,
    days: ["monday", "wednesday", "friday"],
    classLength: 30,
    from: "16:00",
    to: "18:00",
    feeChoice: "pay",
    timingConsent: true,
    referral: "friend_family",
    whatsappGroup: "yes",
    terms: true,
  };
  const families = (await src.people.families()).map((f) => f.email);
  const asSibling = await createMockEnrollment((e) => families.includes(e.trim().toLowerCase())).submit(draft, NOW);
  const asNew = await createMockEnrollment(() => false).submit(draft, NOW);
  assert.equal(asSibling.status, "ok");
  assert.equal(asNew.status, "ok");
  assert.notEqual(asSibling.status === "ok" && asSibling.href, asNew.status === "ok" && asNew.href, "a sibling takes another route than a new family");
  assert.match(asSibling.status === "ok" ? asSibling.href : "", /review/);
});

test("weekOf: Monday to Sunday in the learner's zone; the pager stops where the classes stop", async () => {
  const { weekOf } = await import("./view.ts");
  const at = (iso: string, id: string) =>
    ({ id, studentId: "s", teacherId: "t", courseId: null, startsAt: iso, minutes: 30, kind: "regular", state: "ended", status: "present" }) as never;
  // Thu 3 Dec 2026, 02:00 UTC is still Wed 2 Dec in Chicago.
  const now = new Date("2026-12-03T02:00:00Z");
  const sessions = [at("2026-11-24T16:00:00Z", "a"), at("2026-12-01T16:00:00Z", "b"), at("2026-12-07T05:30:00Z", "c")];
  const w = weekOf(undefined, "America/Chicago", now, sessions);
  assert.equal(w.monday, "2026-11-30");
  assert.equal(w.sunday, "2026-12-06");
  assert.ok(w.isThisWeek);
  // "c" is 7 Dec 05:30 UTC = Sun 6 Dec 11:30 PM in Chicago: inside this week.
  assert.deepEqual(w.inWeek.map((s: { id: string }) => s.id), ["b", "c"]);
  assert.equal(w.prev, "2026-11-23");
  assert.equal(w.next, null);
  const back = weekOf("2026-11-26", "America/Chicago", now, sessions);
  assert.equal(back.monday, "2026-11-23");
  assert.equal(back.isThisWeek, false);
  assert.equal(back.prev, null);
  assert.equal(weekOf("2026-02-30", "America/Chicago", now, sessions).monday, "2026-11-30");
});

test("absences in a row: only held classes count, back from the latest; three or more reach the parent", async () => {
  const { absencesInARow, attentionItems } = await import("./view.ts");
  const s = (day: number, status: string, id = `x${day}`) =>
    ({ id, studentId: "c1", teacherId: "t", courseId: null, startsAt: `2026-11-${String(day).padStart(2, "0")}T16:00:00Z`, minutes: 30, kind: "regular", state: "ended", status }) as never;
  // A teacher no-show in the middle is not the child's, so the run goes on past it.
  const run = [s(20, "present"), s(22, "student-absent"), s(24, "teacher-no-show"), s(25, "student-absent"), s(27, "student-absent")];
  assert.equal(absencesInARow(run), 3);
  assert.equal(absencesInARow([...run, s(29, "present")]), 0);
  assert.equal(absencesInARow([s(20, "student-absent"), s(22, "student-absent")]), 2);
  const view = { children: [{ id: "c1", firstName: "Yusuf" }], sessions: run, confirmations: [], notices: [] } as never;
  const fmt = { day: (iso: string) => iso.slice(0, 10), time: () => "4:00 PM CT" };
  const items = attentionItems(view, new Date("2026-11-28T00:00:00Z"), "America/Chicago", fmt);
  assert.equal(items[0].id, "absences-c1");
  assert.match(items[0].text, /^Yusuf missed the last 3 classes in a row\./);
  assert.equal(items[0].href, "/p/messages/new?child=c1");
});

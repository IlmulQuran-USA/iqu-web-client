import assert from "node:assert/strict";
import { test } from "node:test";
import type { Account } from "../../data/contracts/people.ts";
import { memoryStore } from "../../data/mock/admin-repo.ts";
import { createMockSource } from "../../data/mock/index.ts";
import { decideAccess } from "../auth/access.ts";
import { confirmWeekShape, detailExists, isDetailPath } from "../auth/exists.ts";
import { attachmentLabel, attachmentProblem, readAttachment } from "./attachments.ts";
import { familyBilling, previewAccount } from "./billing.ts";
import { decideJoin, joinOpensAt, joinState, previewJoinState } from "./join.ts";
import { homeworkWith, nextClass, recentHomework } from "./learner.ts";

/*
 * Portal Batch 4: the adult learner (student@, Farhana Karim, Toronto,
 * Tarjumatul Quran, her own billing). Guards in both directions (student@
 * never sees parent@'s family or any other student's data, and parent@
 * never sees hers), the real-404 check for detail pages, her billing as she
 * sees it, the Join window, and her messages, homework and feedback reaching
 * the team.
 */

const NOW = new Date("2026-12-02T15:00:00Z");
const source = () => {
  const store = memoryStore();
  return { store, src: createMockSource(() => NOW, store) };
};
const FARHANA = { name: "Farhana Karim", familyId: "f-karim", role: "student" as const, studentId: "s-farhana" };
const AMINA = { name: "Amina Siddiqui", familyId: "f-siddiqui", role: "parent" as const, studentId: null };
const STUDENT: Account = { id: "u-student", email: "student@example.com", name: "Farhana Karim", roles: ["student"], familyId: "f-karim", studentId: "s-farhana", teacherId: null };
const PARENT: Account = { id: "u-parent", email: "parent@example.com", name: "Amina Siddiqui", roles: ["parent"], familyId: "f-siddiqui", studentId: null, teacherId: null };
const ADMIN: Account = { id: "u-admin", email: "admin@example.com", name: "Preview Admin", roles: ["admin"], familyId: null, studentId: null, teacherId: null };

/* ── Guards, both directions ─────────────────────────────────────────── */

test("student@'s view is her own record only: no Siddiqui child, class, payment or message", async () => {
  const { src } = source();
  const v = (await src.family.learner("s-farhana"))!;
  assert.equal(v.student.id, "s-farhana");
  assert.equal(v.student.zone, "America/Toronto");
  assert.equal(v.student.courseId, "tarjumatul-quran");
  assert.deepEqual(v.children.map((c) => c.id), ["s-farhana"]);
  assert.ok(v.sessions.length > 0 && v.sessions.every((s) => s.studentId === "s-farhana"));
  assert.equal(v.billing?.familyId, "f-karim");
  assert.ok(v.threads.every((t) => t.familyId === "f-karim"));
  assert.deepEqual(v.confirmations, [], "the Friday check is a parent's");
  assert.ok(v.sessions.every((s) => !("overlapMinutes" in s)), "status and class length, never the Zoom minutes");
  const text = JSON.stringify(v);
  for (const other of ["f-siddiqui", "s-yusuf", "s-maryam", "Siddiqui"]) assert.equal(text.includes(other), false, `no ${other} in student@'s view`);
});

test("only an adult learner has a learner view: a child's id, an unknown id, or nothing is null", async () => {
  const { src } = source();
  assert.equal(await src.family.learner("s-yusuf"), null, "a parent's child is not an adult learner");
  assert.equal(await src.family.learner("s-maryam"), null);
  assert.equal(await src.family.learner("s-nobody"), null);
  assert.equal(await src.family.learner(""), null);
});

test("parent@'s view never holds Farhana's data, and its notices link into /p", async () => {
  const { src } = source();
  const v = (await src.family.view("f-siddiqui"))!;
  assert.equal(JSON.stringify(v).includes("s-farhana"), false);
  assert.ok(v.notices.every((n) => !n.href || n.href.startsWith("/p/")));
  const mine = (await src.family.learner("s-farhana"))!;
  assert.ok(mine.notices.every((n) => !n.href || n.href.startsWith("/s/")), "her notices link into /s");
});

test("the student and parent areas send each other's role to its own home", () => {
  assert.deepEqual(decideAccess({ pathname: "/p/overview", enabled: true, session: { roles: ["student"] } }), { action: "redirect", to: "/s/overview" });
  assert.deepEqual(decideAccess({ pathname: "/p/children/s-yusuf", enabled: true, session: { roles: ["student"] } }), { action: "redirect", to: "/s/overview" });
  assert.deepEqual(decideAccess({ pathname: "/s/billing", enabled: true, session: { roles: ["parent"] } }), { action: "redirect", to: "/p/overview" });
  assert.deepEqual(decideAccess({ pathname: "/s/classroom/x", enabled: true, session: null }), { action: "redirect", to: "/login?next=%2Fs%2Fclassroom%2Fx" });
});

test("every learner write is her own: another family, another student, or a parent writing as her is refused", async () => {
  const { src, store } = source();
  const v = (await src.family.learner("s-farhana"))!;
  const due = (await src.progress.forStudent("s-farhana"))!.homework.find((h) => h.status === "due")!;
  // Into the Siddiqui family.
  assert.equal((await src.family.apply({ k: "parent.message", familyId: "f-siddiqui", subject: "Hi", text: "Hello", studentId: null }, FARHANA)).ok, false);
  // About a Siddiqui child, inside her own family.
  assert.equal((await src.family.apply({ k: "parent.message", familyId: "f-karim", subject: "Hi", text: "Hello", studentId: "s-yusuf" }, FARHANA)).ok, false);
  // Homework for another student, or someone else's homework id.
  assert.equal((await src.family.apply({ k: "learner.homework", familyId: "f-karim", studentId: "s-yusuf", homeworkId: due.id, text: "Answer", file: null }, FARHANA)).ok, false);
  assert.equal((await src.family.apply({ k: "learner.homework", familyId: "f-karim", studentId: "s-farhana", homeworkId: "hw-s-yusuf-1", text: "Answer", file: null }, FARHANA)).ok, false);
  // A parent cannot write as a learner, even in their own family.
  assert.equal((await src.family.apply({ k: "learner.feedback", familyId: "f-siddiqui", studentId: "s-yusuf", text: "Great classes", file: null }, AMINA)).ok, false);
  // A reply into the Siddiquis' conversation.
  const theirs = await src.family.apply({ k: "parent.message", familyId: "f-siddiqui", subject: "Eid", text: "Classes on Eid?", studentId: null }, AMINA);
  assert.ok(theirs.ok);
  const reply = await src.family.apply({ k: "parent.reply", familyId: "f-karim", threadId: `th-p-${theirs.ok ? theirs.id : ""}`, text: "Reading this" }, FARHANA);
  assert.equal(reply.ok, false);
  assert.equal(store.ops.length, 1, "only the parent's own message was kept");
  assert.equal(v.threads.some((t) => t.subject === "Eid"), false);
});

/* ── Real 404s: detail pages are looked up in the person's own view ─── */

test("student@'s detail pages: her own class, report, earned certificate and receipt exist; parent@'s do not", async () => {
  const { src } = source();
  const mine = (await src.family.learner("s-farhana"))!;
  const theirs = (await src.family.view("f-siddiqui"))!;
  const p = (await src.progress.forStudent("s-farhana"))!;
  const receipt = mine.billing!.payments.find((x) => x.status === "paid")!;
  assert.equal(await detailExists(`/s/classroom/${mine.sessions[0].id}`, STUDENT, src), true);
  assert.equal(await detailExists(`/s/classroom/${theirs.sessions[0].id}`, STUDENT, src), false, "a Siddiqui class");
  assert.equal(await detailExists(`/s/reports/${p.reports[0].id}`, STUDENT, src), true);
  assert.equal(await detailExists(`/s/reports/rp-s-yusuf-2026-11`, STUDENT, src), false);
  assert.equal(await detailExists("/s/certificates/ct-s-farhana-1", STUDENT, src), true, "earned");
  assert.equal(await detailExists("/s/certificates/ct-s-farhana-2", STUDENT, src), false, "locked: no page yet");
  assert.equal(await detailExists(`/s/billing/receipts/${receipt.id}`, STUDENT, src), true);
  const theirReceipt = theirs.billing!.payments.find((x) => x.status === "paid")!;
  assert.equal(await detailExists(`/s/billing/receipts/${theirReceipt.id}`, STUDENT, src), false);
  assert.equal(await detailExists("/s/messages/new", STUDENT, src), null, "the new-message page is not a detail page");
});

test("parent@'s detail pages refuse Farhana's records, and a parent account has no learner pages", async () => {
  const { src } = source();
  const mine = (await src.family.learner("s-farhana"))!;
  assert.equal(await detailExists("/p/children/s-yusuf", PARENT, src), true);
  assert.equal(await detailExists("/p/children/s-farhana", PARENT, src), false);
  assert.equal(await detailExists("/p/reports/rp-s-farhana-2026-11", PARENT, src), false);
  assert.equal(await detailExists(`/s/classroom/${mine.sessions[0].id}`, PARENT, src), false, "no student id: nothing to show");
  assert.equal(await detailExists("/p/children/%E0%A4%A", PARENT, src), false, "a broken id");
  assert.equal(await detailExists(`/p/children/${"x".repeat(200)}`, PARENT, src), false, "an overlong id");
});

test("admin detail pages exist only for real records; the confirm week must look like a week", async () => {
  const { src } = source();
  const snap = await src.admin.snapshot();
  assert.equal(await detailExists(`/a/registrations/${snap.registrations[0].reference}`, ADMIN, src), true);
  assert.equal(await detailExists("/a/registrations/IQU-NOPE", ADMIN, src), false);
  assert.equal(await detailExists("/a/billing/families/f-siddiqui", ADMIN, src), true);
  assert.equal(await detailExists("/a/billing/families/f-nobody", ADMIN, src), false);
  assert.equal(isDetailPath("/a/overview"), false);
  assert.equal(confirmWeekShape("/p/confirm/2026-W48"), true);
  assert.equal(confirmWeekShape("/p/confirm/nonsense"), false);
  assert.equal(confirmWeekShape("/p/overview"), null);
});

/* ── Her billing, as she sees it ─────────────────────────────────────── */

test("Farhana's billing: one tuition line in her own words, charged on a 1st, links into /s", async () => {
  const { src } = source();
  const v = (await src.family.learner("s-farhana"))!;
  const b = familyBilling(v.billing!, v.children, "2026-12-02", { base: "/s", self: true });
  assert.equal(b.lines.length, 1);
  assert.equal(b.lines[0].studentId, "s-farhana");
  assert.equal(b.scholarships.length, 0);
  if (b.nextCharge) assert.equal(b.nextCharge.on.slice(8), "01", "always on a 1st");
  assert.equal(JSON.stringify(b).includes("/p/"), false, "no family-portal link in her billing");
  // A failed payment and unpaid months: what to do next, in her own words, every action inside /s.
  for (const state of ["past_due", "unpaid"] as const) {
    const shaped = familyBilling(previewAccount(v.billing!, state, "2026-12-02"), v.children, "2026-12-02", { base: "/s", self: true });
    assert.ok(shaped.notice, `${state}: a notice`);
    assert.ok(shaped.notice.actions.length > 0, `${state}: something to do`);
    for (const a of shaped.notice.actions) assert.ok(a.href.startsWith("/s/") || a.href.startsWith("/legal/"), `${state}: ${a.href}`);
    assert.equal(/your family|your child/i.test(JSON.stringify(shaped.notice)), false, `${state}: worded to her`);
  }
  // The free first month: nothing charged during it.
  const free = familyBilling(previewAccount(v.billing!, "free_month", "2026-12-02"), v.children, "2026-12-02", { base: "/s", self: true });
  assert.ok(free.history.some((h) => h.kind === "free"));
  if (free.nextCharge) assert.equal(free.nextCharge.on.slice(8), "01");
});

/* ── The Join window ─────────────────────────────────────────────────── */

test("Join: ghost until 10 minutes before, open from then until 30 minutes after the end", () => {
  const start = "2026-12-02T23:00:00.000Z";
  const t = (iso: string) => new Date(iso).getTime();
  assert.equal(joinState(start, 60, t("2026-12-02T22:49:59Z")), "disabled");
  assert.equal(joinState(start, 60, t("2026-12-02T22:50:00Z")), "armed");
  assert.equal(joinState(start, 60, t("2026-12-02T22:59:59Z")), "armed");
  assert.equal(joinState(start, 60, t("2026-12-02T23:00:00Z")), "live");
  assert.equal(joinState(start, 60, t("2026-12-03T00:29:59Z")), "live", "a late-running class can still be joined");
  assert.equal(joinState(start, 60, t("2026-12-03T00:30:00Z")), "ended");
  assert.equal(joinOpensAt(start).toISOString(), "2026-12-02T22:50:00.000Z");
});

test("Join hands out a link only for her own class inside its window; the preview switch is mock-only", () => {
  const own = [{ id: "cs-1", startsAt: "2026-12-02T23:00:00.000Z", minutes: 60 }];
  const t = (iso: string) => new Date(iso).getTime();
  assert.deepEqual(decideJoin(own, "cs-1", t("2026-12-02T22:55:00Z")), { ok: true });
  assert.deepEqual(decideJoin(own, "cs-someone-else", t("2026-12-02T22:55:00Z")), { ok: false, reason: "not-yours" });
  const early = decideJoin(own, "cs-1", t("2026-12-02T20:00:00Z"));
  assert.equal(early.ok, false);
  assert.equal(!early.ok && early.reason, "too-early");
  assert.deepEqual(decideJoin(own, "cs-1", t("2026-12-03T02:00:00Z")), { ok: false, reason: "ended" });
  // ?join=live opens the window early, but only on mock data.
  assert.deepEqual(decideJoin(own, "cs-1", t("2026-12-02T20:00:00Z"), previewJoinState("live", true)), { ok: true });
  assert.equal(previewJoinState("live", false), null, "never on live data");
  assert.equal(previewJoinState("nonsense", true), null);
  assert.equal(previewJoinState(["armed", "live"], true), "armed");
});

test("the next class is the first whose join window is still open", () => {
  const s = (id: string, startsAt: string) => ({ id, startsAt, minutes: 60 });
  const list = [s("b", "2026-12-04T23:00:00.000Z"), s("a", "2026-12-02T14:30:00.000Z"), s("old", "2026-11-30T23:00:00.000Z")];
  assert.equal(nextClass(list, NOW.getTime())?.id, "a", "started 30 minutes ago: still joinable");
  assert.equal(nextClass(list, new Date("2026-12-02T16:00:00Z").getTime())?.id, "b");
  assert.equal(nextClass([], NOW.getTime()), null);
});

/* ── What she sends reaches the team ─────────────────────────────────── */

test("a message from student@ reaches the admin inbox under her family, with its attachment; the reply comes back to /s", async () => {
  const { src } = source();
  const file = { name: "tafsir-notes.pdf", size: 120_000, type: "application/pdf" };
  const sent = await src.family.apply({ k: "parent.message", familyId: "f-karim", subject: "A question about 2:26", text: "Could we look at the parable again?", studentId: null, file }, FARHANA);
  assert.ok(sent.ok);
  const threadId = `th-p-${sent.ok ? sent.id : ""}`;
  const snap = await src.admin.snapshot();
  const t = snap.threads.find((x) => x.id === threadId)!;
  assert.equal(t.familyId, "f-karim");
  assert.equal(t.messages[0].from, "parent", "the account holder's side");
  assert.deepEqual(t.messages[0].attachment, file);
  const entry = snap.audit.find((a) => a.after === "new message from the student");
  assert.ok(entry, "the audit says it came from the student");
  assert.deepEqual(entry.actorRoles, ["student"]);

  assert.ok((await src.admin.apply({ k: "message.reply", threadId, text: "Yes, next class in sha Allah." }, { name: "Preview Admin", roles: ["admin"] })).ok);
  const v = (await src.family.learner("s-farhana"))!;
  assert.equal(v.threads.find((x) => x.id === threadId)?.messages.at(-1)?.from, "admin");
  const notice = v.notices.find((n) => n.kind === "message" && n.href === `/s/messages/${threadId}`);
  assert.ok(notice && !notice.read, "a new notice, linking into /s");
});

test("homework: her due item is handed in once, shows as handed in, and other items are refused", async () => {
  const { src } = source();
  const due = (await src.progress.forStudent("s-farhana"))!.homework.find((h) => h.status === "due")!;
  const reviewed = (await src.progress.forStudent("s-farhana"))!.homework.find((h) => h.status === "reviewed")!;
  assert.equal((await src.family.apply({ k: "learner.homework", familyId: "f-karim", studentId: "s-farhana", homeworkId: due.id, text: "", file: null }, FARHANA)).ok, false, "text or a file");
  const audio = { name: "recitation.m4a", size: 2_400_000, type: "audio/mp4" };
  assert.ok((await src.family.apply({ k: "learner.homework", familyId: "f-karim", studentId: "s-farhana", homeworkId: due.id, text: "My summary", file: audio }, FARHANA)).ok);
  const again = await src.family.apply({ k: "learner.homework", familyId: "f-karim", studentId: "s-farhana", homeworkId: due.id, text: "Again", file: null }, FARHANA);
  assert.deepEqual(again, { ok: false, error: "You already handed this in." });
  assert.equal((await src.family.apply({ k: "learner.homework", familyId: "f-karim", studentId: "s-farhana", homeworkId: reviewed.id, text: "Late", file: null }, FARHANA)).ok, false, "only a due item");

  const v = (await src.family.learner("s-farhana"))!;
  assert.equal(v.submissions.length, 1);
  const items = homeworkWith((await src.progress.forStudent("s-farhana"))!.homework, v.submissions);
  const handed = items.find((h) => h.id === due.id)!;
  assert.equal(handed.status, "submitted");
  assert.deepEqual(handed.submission?.file, audio);
  assert.deepEqual(handed.submission?.by, { role: "student", name: "Farhana Karim" });
  assert.equal((await src.admin.snapshot()).homework.length, 1, "the team can see it");
});

test("parent@ hands in homework for her own children only, labelled with her name; another family's child is refused and a real 404", async () => {
  const { src, store } = source();
  const yusufDue = (await src.progress.forStudent("s-yusuf"))!.homework.find((h) => h.status === "due")!;
  const farhanaDue = (await src.progress.forStudent("s-farhana"))!.homework.find((h) => h.status === "due")!;
  const photo = { name: "sabaq.jpg", size: 800_000, type: "image/jpeg" };
  // Another family's child: refused, with the form's family or a forged one.
  assert.deepEqual(await src.family.apply({ k: "parent.homework", familyId: "f-siddiqui", studentId: "s-farhana", homeworkId: farhanaDue.id, text: "Answer", file: null }, AMINA), { ok: false, error: "Choose one of your children." });
  assert.equal((await src.family.apply({ k: "parent.homework", familyId: "f-karim", studentId: "s-farhana", homeworkId: farhanaDue.id, text: "Answer", file: null }, AMINA)).ok, false, "a forged family id");
  // Another parent, for Yusuf.
  const other = (await src.admin.snapshot()).families.find((f) => f.id !== "f-siddiqui" && f.id !== "f-karim")!;
  const OTHER = { name: other.guardianName, familyId: other.id, role: "parent" as const, studentId: null };
  assert.equal((await src.family.apply({ k: "parent.homework", familyId: other.id, studentId: "s-yusuf", homeworkId: yusufDue.id, text: "Answer", file: null }, OTHER)).ok, false);
  assert.equal(await detailExists("/p/children/s-yusuf", { ...PARENT, id: "u-other", familyId: other.id }, src), false, "another family's child: real 404");
  // The learner keeps her own op; a parent cannot use it.
  assert.equal((await src.family.apply({ k: "parent.homework", familyId: "f-karim", studentId: "s-farhana", homeworkId: farhanaDue.id, text: "Answer", file: null }, FARHANA)).ok, false);
  assert.equal((await src.family.apply({ k: "learner.homework", familyId: "f-siddiqui", studentId: "s-yusuf", homeworkId: yusufDue.id, text: "Answer", file: null }, AMINA)).ok, false);
  // Someone else's homework id, and an item that is not due.
  assert.equal((await src.family.apply({ k: "parent.homework", familyId: "f-siddiqui", studentId: "s-yusuf", homeworkId: farhanaDue.id, text: "Answer", file: null }, AMINA)).ok, false);
  assert.equal((await src.family.apply({ k: "parent.homework", familyId: "f-siddiqui", studentId: "s-yusuf", homeworkId: "hw-s-yusuf-2", text: "Late", file: null }, AMINA)).ok, false, "only a due item");
  assert.equal(store.ops.length, 0, "nothing refused was kept");

  // Her own child: accepted once.
  assert.ok((await src.family.apply({ k: "parent.homework", familyId: "f-siddiqui", studentId: "s-yusuf", homeworkId: yusufDue.id, text: "He read it three times.", file: photo }, AMINA)).ok);
  assert.deepEqual(await src.family.apply({ k: "parent.homework", familyId: "f-siddiqui", studentId: "s-yusuf", homeworkId: yusufDue.id, text: "Again", file: null }, AMINA), { ok: false, error: "This was already handed in." });

  const v = (await src.family.view("f-siddiqui"))!;
  assert.equal(v.submissions.length, 1);
  assert.deepEqual(v.submissions[0].by, { role: "parent", name: "Amina Siddiqui" });
  const handed = homeworkWith((await src.progress.forStudent("s-yusuf"))!.homework, v.submissions).find((h) => h.id === yusufDue.id)!;
  assert.equal(handed.status, "submitted");
  assert.deepEqual(handed.submission?.file, photo);
  const snap = await src.admin.snapshot();
  assert.equal(snap.homework.length, 1, "the team can see it");
  assert.equal(snap.homework[0].familyId, "f-siddiqui");
  assert.ok(snap.audit.some((a) => a.action === "parent.homework" && !!a.after?.includes("Yusuf")));
  assert.equal((await src.family.view(other.id))!.submissions.length, 0, "no other family sees it");
  assert.equal((await src.family.learner("s-farhana"))!.submissions.length, 0, "nor student@");
});

test("feedback from student@ shows on the admin's Feedback page with her name", async () => {
  const { src } = source();
  assert.equal((await src.family.apply({ k: "learner.feedback", familyId: "f-karim", studentId: "s-farhana", text: "ok", file: null }, FARHANA)).ok, false, "too short");
  const r = await src.family.apply({ k: "learner.feedback", familyId: "f-karim", studentId: "s-farhana", text: "A word list after each class would help.", file: null }, FARHANA);
  assert.ok(r.ok);
  const fb = (await src.admin.snapshot()).feedback.find((f) => f.text === "A word list after each class would help.")!;
  assert.equal(fb.from, "student");
  assert.equal(fb.name, "Farhana Karim");
});

/* ── Attachments ─────────────────────────────────────────────────────── */

test("attachments: photos, PDFs and recordings up to 10 MB; anything else is refused in plain words", () => {
  assert.equal(attachmentProblem({ name: "page.jpg", size: 500_000, type: "image/jpeg" }), null);
  assert.equal(attachmentProblem({ name: "IMG_0001.HEIC", size: 2_000_000, type: "" }), null, "no type from the phone: the extension decides");
  assert.match(attachmentProblem({ name: "setup.exe", size: 1000, type: "application/octet-stream" })!, /can’t be attached/);
  assert.match(attachmentProblem({ name: "notes.pdf", size: 1000, type: "text/html" })!, /can’t be attached/, "a renamed file");
  assert.match(attachmentProblem({ name: "long.wav", size: 11 * 1024 * 1024, type: "audio/wav" })!, /11 MB/);
  assert.match(attachmentProblem({ name: "empty.png", size: 0, type: "image/png" })!, /empty/);
  assert.equal(readAttachment(null), undefined);
  assert.match(readAttachment("{not json") as string, /could not be read/);
  assert.deepEqual(readAttachment(JSON.stringify({ name: " a.pdf ", size: 1000.4, type: "application/pdf" })), { name: "a.pdf", size: 1000, type: "application/pdf" });
  assert.equal(attachmentLabel({ name: "a.pdf", size: 2_621_440, type: "application/pdf" }), "a.pdf (PDF, 2.5 MB)");
});

test("homework history: to-do work always, handed-in and checked work from the last month only (W-STU-05.4)", () => {
  const items = [
    { id: "a", due: "2026-10-01", status: "due" as const },
    { id: "b", due: "2026-11-02", status: "reviewed" as const },
    { id: "c", due: "2026-11-01", status: "submitted" as const },
    { id: "d", due: "2026-10-20", status: "reviewed" as const },
  ];
  // 3 Dec minus 31 days = 2 Nov.
  assert.deepEqual(recentHomework(items, "2026-12-03").map((h) => h.id), ["a", "b"]);
});

test("progress: the Tajweed rubric is for the Quran-reading courses only", async () => {
  const data = source().src;
  const yusuf = await data.progress.forStudent("s-yusuf");
  assert.deepEqual(yusuf?.tajweed?.map((t) => t.rating), ["strong", "improving", "strong"]);
  const farhana = await data.progress.forStudent("s-farhana");
  assert.equal(farhana?.tajweed, null);
});

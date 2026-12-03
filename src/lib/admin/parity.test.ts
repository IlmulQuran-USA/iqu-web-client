import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAdmin } from "../../data/mock/admin.ts";
import { buildDataset } from "../../data/mock/build.ts";
import { liveStateOf, type ClassSession } from "../../data/contracts/schedule.ts";
import { globalSearch, matches, SEARCH_LIMIT } from "./search.ts";

/* Parity audit (3 Dec 2026): the admin global search and the live board's states. */

const NOW = new Date("2026-11-28T00:30:00Z");
const snap = buildAdmin(buildDataset(NOW), NOW);

test("global search finds a student, a family, a teacher and a reference, and each hit links to its page", () => {
  const yusuf = snap.students.find((s) => s.id === "s-yusuf")!;
  const ref = snap.registrations.find((r) => r.studentId === yusuf.id)!.reference;
  const byName = globalSearch(snap, `${yusuf.firstName} ${yusuf.lastName}`);
  const student = byName.groups.find((g) => g.label === "Students")!.hits[0];
  assert.equal(student.href, `/a/registrations/${ref}`);

  const byRef = globalSearch(snap, ref.toLowerCase());
  assert.ok(byRef.groups.some((g) => g.hits.some((h) => h.href === `/a/registrations/${ref}`)), "an IQU number finds its record");

  const fam = snap.families.find((f) => f.id === yusuf.familyId)!;
  const byEmail = globalSearch(snap, fam.email.toUpperCase());
  assert.equal(byEmail.groups.find((g) => g.label === "Families")!.hits[0].href, `/a/billing/families/${fam.id}`);

  const teacher = snap.teachers[0];
  assert.ok(globalSearch(snap, teacher.name.split(" ").at(-1)!).groups.some((g) => g.label === "Teachers"));
});

test("global search ignores one-letter queries, matches every word, finds digits, and caps each group", () => {
  assert.equal(globalSearch(snap, "a").total, 0);
  assert.equal(globalSearch(snap, "  ").total, 0);
  assert.ok(matches("ali khan", "Ayaan Ali Khan"));
  assert.ok(!matches("ali zzz", "Ayaan Ali Khan"));
  assert.ok(matches("(214) 555-0101", "+1 214 555 0101"), "a phone number in any format");
  assert.ok(!matches("12", "+1 214 555 0101"), "fewer than four digits never match by digits");
  const wide = globalSearch(snap, "e");
  assert.equal(wide.total, 0);
  const many = globalSearch(snap, "an");
  for (const g of many.groups) assert.ok(g.hits.length <= SEARCH_LIMIT);
});

test("the live board state follows who is in the meeting, and the no-show alert waits for the threshold in settings", () => {
  const t = { presentPercent: 80, partialPercent: 30, noShowAlertMinutes: 10 };
  const start = "2026-11-28T00:00:00Z";
  const at = (min: number) => new Date(Date.parse(start) + min * 60_000);
  const s = (presence: ClassSession["presence"], state: ClassSession["state"] = "in_progress") => ({ state, startsAt: start, presence });
  const here = (min: number) => ({ from: at(min).toISOString(), to: null });
  assert.equal(liveStateOf(s(null, "upcoming"), at(-5), t).kind, "upcoming");
  assert.equal(liveStateOf(s({ teacher: null, student: null }), at(3), t).kind, "not-started");
  assert.deepEqual(liveStateOf(s({ teacher: here(0), student: here(2) }), at(9), t), { kind: "running", since: at(2).toISOString() });
  assert.equal(liveStateOf(s({ teacher: here(0), student: null }), at(4), t).kind, "student-not-joined");
  assert.deepEqual(liveStateOf(s({ teacher: null, student: here(1) }), at(5), t), { kind: "teacher-waiting", since: at(1).toISOString(), noShow: false });
  assert.deepEqual(liveStateOf(s({ teacher: null, student: here(1) }), at(10), t), { kind: "teacher-waiting", since: at(1).toISOString(), noShow: true });
  // Someone who left is no longer "in" the meeting.
  assert.equal(liveStateOf(s({ teacher: { from: at(0).toISOString(), to: at(3).toISOString() }, student: here(1) }), at(12), t).kind, "teacher-waiting");
  assert.equal(liveStateOf(s({ teacher: here(0), student: here(0) }, "ended"), at(70), t).kind, "ended");
});

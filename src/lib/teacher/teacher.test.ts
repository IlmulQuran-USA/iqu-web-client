import assert from "node:assert/strict";
import { test } from "node:test";
import type { Account } from "../../data/contracts/people.ts";
import type {
  TeacherClass,
  TeacherStudent,
} from "../../data/contracts/teaching.ts";
import { memoryStore } from "../../data/mock/admin-repo.ts";
import { createMockSource } from "../../data/mock/index.ts";
import { decideAccess } from "../auth/access.ts";
import { detailExists, isDetailPath } from "../auth/exists.ts";
import { decideJoin, joinState } from "../family/join.ts";
import {
  dhakaWeek,
  dualTime,
  nextRow,
  scheduleRows,
  studentSide,
  studentSides,
  weeklyPattern,
} from "./schedule.ts";

/*
 * Portal Batch 5: the teacher portal (teacher@, Hafez Imran Chowdhury,
 * Dhaka). Time zones (Dhaka first, the student's time beside it, through a
 * clock change), guards in both directions (the teacher sees only their own
 * students and never billing or family details; nobody else reaches /t, and
 * another teacher never sees these students), and the Join window.
 */

const NOW = new Date("2026-12-02T15:00:00Z");
const source = () => createMockSource(() => NOW, memoryStore());
const week = {
  from: new Date(NOW.getTime() - 7 * 86_400_000),
  to: new Date(NOW.getTime() + 14 * 86_400_000),
};

const TEACHER: Account = {
  id: "acc-teacher",
  email: "teacher@example.com",
  name: "Hafez Imran Chowdhury",
  roles: ["teacher"],
  familyId: null,
  studentId: null,
  teacherId: "t-imran",
};
const OTHER_TEACHER: Account = {
  ...TEACHER,
  id: "acc-other",
  teacherId: "t-nadia",
};
const PARENT: Account = {
  id: "u-parent",
  email: "parent@example.com",
  name: "Amina Siddiqui",
  roles: ["parent"],
  familyId: "f-siddiqui",
  studentId: null,
  teacherId: null,
};
const STUDENT: Account = {
  id: "u-student",
  email: "student@example.com",
  name: "Farhana Karim",
  roles: ["student"],
  familyId: "f-karim",
  studentId: "s-farhana",
  teacherId: null,
};

/* ── Time zones ──────────────────────────────────────────────────────── */

test("Dhaka first, the student's time beside it, with the student's day when it is not Dhaka's", () => {
  // 7:30 AM Tuesday in Dhaka is 7:30 PM Monday in Chicago (CST, UTC−6).
  const t = dualTime(new Date("2026-12-01T01:30:00Z"), "America/Chicago");
  assert.equal(t.dhaka, "7:30 AM Dhaka");
  assert.equal(t.student, "7:30 PM CT");
  assert.equal(t.studentDay, "Mon");
  assert.equal(studentSide(t), "Mon 7:30 PM CT");
  // Same calendar day: no weekday for the student.
  const same = dualTime(new Date("2026-12-01T14:00:00Z"), "America/Toronto");
  assert.equal(same.dhaka, "8:00 PM Dhaka");
  assert.equal(same.student, "9:00 AM ET");
  assert.equal(same.studentDay, null);
  // Every North American zone gets its year-round label.
  assert.equal(
    dualTime(new Date("2026-12-01T14:00:00Z"), "America/Los_Angeles").student,
    "6:00 AM PT",
  );
  assert.equal(
    dualTime(new Date("2026-12-01T14:00:00Z"), "America/Halifax").student,
    "10:00 AM AT",
  );
  assert.equal(
    dualTime(new Date("2026-12-01T14:00:00Z"), "America/Phoenix").student,
    "7:00 AM MT",
  );
});

test("a North American clock change moves the class by an hour in Dhaka; the student's label stays CT", () => {
  // 7:00 PM in Chicago, before and after 8 Mar 2026 (CST UTC−6 → CDT UTC−5). Dhaka has no clock change.
  const before = dualTime(new Date("2026-03-03T01:00:00Z"), "America/Chicago");
  const after = dualTime(new Date("2026-03-10T00:00:00Z"), "America/Chicago");
  assert.equal(before.student, "7:00 PM CT");
  assert.equal(after.student, "7:00 PM CT");
  assert.equal(before.dhaka, "7:00 AM Dhaka");
  assert.equal(after.dhaka, "6:00 AM Dhaka");
});

test("the week is Monday to Sunday in Dhaka, read from ?week=, and anything unreadable means this week", () => {
  const w = dhakaWeek("2026-12-03", NOW);
  assert.equal(w.monday, "2026-11-30");
  assert.equal(w.prev, "2026-11-23");
  assert.equal(w.next, "2026-12-07");
  assert.equal(w.days.length, 7);
  assert.equal(
    w.from.toISOString(),
    "2026-11-29T18:00:00.000Z",
    "midnight in Dhaka (UTC+6)",
  );
  assert.equal(w.to.toISOString(), "2026-12-06T18:00:00.000Z");
  assert.equal(w.isThisWeek, true);
  for (const bad of [
    undefined,
    "",
    "2026-02-30",
    "next week",
    "2026-12-3",
    ["2026-12-03", "x"],
  ]) {
    const b = dhakaWeek(bad as string | string[] | undefined, NOW);
    assert.equal(
      b.monday,
      Array.isArray(bad) ? "2026-11-30" : "2026-11-30",
      String(bad),
    );
  }
  assert.equal(dhakaWeek("2027-01-14", NOW).isThisWeek, false);
});

test("weekly class times: regular classes only, one line per Dhaka day and time, Monday first", () => {
  const c = (
    id: string,
    startsAt: string,
    kind: TeacherClass["kind"] = "regular",
  ): TeacherClass => ({
    id,
    studentId: "s",
    courseId: "quran-hifz",
    startsAt,
    minutes: 40,
    kind,
    state: "upcoming",
    status: null,
  });
  const slots = weeklyPattern(
    [
      c("a", "2026-12-08T01:30:00Z"), // Tue 7:30 AM Dhaka / Mon 7:30 PM CT
      c("b", "2026-12-04T01:30:00Z"), // Fri
      c("c", "2026-12-15T01:30:00Z"), // Tue again: same slot
      c("d", "2026-12-07T01:30:00Z"), // Mon
      c("e", "2026-12-05T10:00:00Z", "makeup"),
    ],
    "America/Chicago",
  );
  assert.deepEqual(
    slots.map((s) => `${s.dhakaDay} ${s.dhakaTime} | ${s.student}`),
    [
      "Mon 7:30 AM | Sun 7:30 PM CT",
      "Tue 7:30 AM | Mon 7:30 PM CT",
      "Fri 7:30 AM | Thu 7:30 PM CT",
    ],
  );
});

test("a group in several zones: each different student time once (Denver and Phoenix are both MT in winter)", () => {
  const c: TeacherClass = {
    id: "w",
    studentId: "a",
    courseId: null,
    startsAt: "2026-12-05T16:00:00Z",
    minutes: 60,
    kind: "regular",
    state: "upcoming",
    status: null,
  };
  const [slot] = weeklyPattern(
    [c],
    [
      "America/Denver",
      "America/Phoenix",
      "America/Detroit",
      "America/New_York",
    ],
  );
  assert.equal(`${slot.dhakaDay} ${slot.dhakaTime}`, "Sat 10:00 PM");
  assert.equal(slot.student, "9:00 AM MT, 11:00 AM ET");
  assert.equal(
    studentSides(new Date("2026-12-05T16:00:00Z"), [
      "America/Chicago",
      "America/Chicago",
    ]),
    "10:00 AM CT",
  );
});

/* ── Guards, both directions ─────────────────────────────────────────── */

const ALLOWED_STUDENT_FIELDS = [
  "adult",
  "age",
  "courseId",
  "daysPerWeek",
  "firstName",
  "group",
  "id",
  "lastName",
  "level",
  "minutes",
  "program",
  "zone",
];

test("teacher@ sees only their own active students: eight in monthly courses and their Weekend group, with no family, billing or contact field", async () => {
  const src = source();
  const v = (await src.teaching.view("t-imran", week.from, week.to))!;
  assert.equal(v.teacher.name, "Hafez Imran Chowdhury");
  const monthly = v.students.filter((s) => s.program === "monthly");
  assert.equal(monthly.length, 8);
  assert.ok(monthly.some((s) => s.id === "s-yusuf"));
  assert.ok(v.students.some((s) => s.group === "Weekend group A"));
  for (const s of v.students) {
    assert.deepEqual(
      Object.keys(s).sort(),
      ALLOWED_STUDENT_FIELDS,
      `${s.id}: only the teacher's fields`,
    );
    assert.equal(
      (await src.people.student(s.id))?.teacherId,
      "t-imran",
      `${s.id} is taught by t-imran`,
    );
  }
  assert.ok(
    monthly.every((s) => s.level),
    "a monthly student has the level the enrollment recorded",
  );
  const ids = new Set(v.students.map((s) => s.id));
  assert.ok(v.classes.length > 0);
  for (const c of v.classes) {
    assert.ok(
      ids.has(c.studentId),
      "every class is with one of the teacher's students",
    );
    assert.equal("overlapMinutes" in c, false, "never the Zoom minutes");
    assert.equal("presence" in c, false, "nor the join and leave times");
    assert.equal("teacherId" in c, false);
  }
  const text = JSON.stringify(v);
  // (Yusuf Siddiqui is their student, so his surname is there; his family's id and anything about the family is not.)
  for (const word of [
    "familyId",
    "f-siddiqui",
    "Amina",
    "guardian",
    "email",
    "billing",
    "fund",
    "help",
    "zakat",
    "amountCents",
    "overlap",
    "s-farhana",
  ]) {
    assert.equal(
      text.toLowerCase().includes(word.toLowerCase()),
      false,
      `no "${word}" in the teacher's view`,
    );
  }
});

test("teacher@ cannot open another teacher's student, an adult learner they don't teach, or an unknown id; another teacher cannot open theirs", async () => {
  const src = source();
  const theirs = (await src.teaching.view("t-imran", week.from, week.to))!
    .students;
  const nadia = (await src.teaching.view("t-nadia", week.from, week.to))!
    .students;
  assert.ok(nadia.length > 0);
  assert.equal(
    nadia.some((s) => theirs.some((t) => t.id === s.id)),
    false,
    "no student is in both views",
  );
  for (const id of [nadia[0].id, "s-farhana", "s-nobody", ""])
    assert.equal(await src.teaching.student("t-imran", id), null, id);
  assert.equal(
    await src.teaching.student("t-nadia", "s-yusuf"),
    null,
    "the other direction",
  );
  assert.equal(await src.teaching.view("t-nobody", week.from, week.to), null);
  // The real-404 check the proxy runs on /t/students/[id].
  assert.equal(isDetailPath("/t/students/s-yusuf"), true);
  assert.equal(await detailExists("/t/students/s-yusuf", TEACHER, src), true);
  assert.equal(
    await detailExists(`/t/students/${nadia[0].id}`, TEACHER, src),
    false,
  );
  assert.equal(
    await detailExists("/t/students/s-yusuf", OTHER_TEACHER, src),
    false,
  );
  assert.equal(
    await detailExists(`/t/students/${nadia[0].id}`, OTHER_TEACHER, src),
    true,
  );
  assert.equal(
    await detailExists("/t/students/s-yusuf", PARENT, src),
    false,
    "a parent has no teacher id",
  );
  assert.equal(
    await detailExists("/t/students/%E0%A4%A", TEACHER, src),
    false,
    "a broken id",
  );
});

test("teacher@ never reaches billing, the ledger, admin pages or the family and student portals; no one else reaches /t", () => {
  const teacher = { roles: TEACHER.roles };
  for (const path of [
    "/a/live",
    "/a/billing",
    "/a/billing/families/f-siddiqui",
    "/a/discounts",
    "/a/donations",
    "/p/overview",
    "/p/billing",
    "/p/children/s-yusuf",
    "/s/overview",
    "/s/billing",
  ]) {
    assert.deepEqual(
      decideAccess({ pathname: path, enabled: true, session: teacher }),
      { action: "redirect", to: "/t/today" },
      path,
    );
  }
  for (const path of [
    "/t/today",
    "/t/schedule",
    "/t/students",
    "/t/students/s-yusuf",
  ]) {
    assert.deepEqual(
      decideAccess({ pathname: path, enabled: true, session: teacher }),
      { action: "next" },
      path,
    );
    assert.deepEqual(
      decideAccess({
        pathname: path,
        enabled: true,
        session: { roles: PARENT.roles },
      }),
      { action: "redirect", to: "/p/overview" },
      `parent → ${path}`,
    );
    assert.deepEqual(
      decideAccess({
        pathname: path,
        enabled: true,
        session: { roles: STUDENT.roles },
      }),
      { action: "redirect", to: "/s/overview" },
      `student → ${path}`,
    );
    assert.equal(
      decideAccess({ pathname: path, enabled: true, session: null }).action,
      "redirect",
      `signed out → ${path}`,
    );
    assert.deepEqual(
      decideAccess({ pathname: path, enabled: false, session: teacher }),
      { action: "notFound" },
      `production → ${path}`,
    );
  }
});

/* ── The schedule and the Join window ────────────────────────────────── */

test("a Weekend group is one class for the teacher; one-to-one classes stay one row each", () => {
  const st = (id: string, group: string | null): TeacherStudent => ({
    id,
    firstName: id,
    lastName: "X",
    age: 9,
    adult: false,
    program: group ? "weekend" : "monthly",
    courseId: group ? null : "quran-hifz",
    group,
    level: null,
    daysPerWeek: 2,
    minutes: 60,
    zone: "America/Chicago",
  });
  const cls = (
    id: string,
    studentId: string,
    startsAt: string,
  ): TeacherClass => ({
    id,
    studentId,
    courseId: null,
    startsAt,
    minutes: 60,
    kind: "regular",
    state: "upcoming",
    status: null,
  });
  const rows = scheduleRows(
    [
      cls("w1", "a", "2026-12-05T16:00:00Z"),
      cls("w2", "b", "2026-12-05T16:00:00Z"),
      cls("m1", "c", "2026-12-05T16:00:00Z"),
      cls("x", "stranger", "2026-12-05T17:00:00Z"),
    ],
    [st("a", "Weekend group A"), st("b", "Weekend group A"), st("c", null)],
  );
  assert.equal(
    rows.length,
    2,
    "the group's two sessions are one row; a class with no known student is dropped",
  );
  assert.deepEqual(
    rows.find((r) => r.group)?.students.map((s) => s.id),
    ["a", "b"],
  );
  assert.equal(rows.find((r) => r.group)?.sessionId, "w1");
});

test("Join for the teacher: their own class only, from 10 minutes before the start to 30 minutes after the end", async () => {
  const src = source();
  const mine = (await src.teaching.view("t-imran", week.from, week.to))!
    .classes;
  const nadia = (await src.teaching.view("t-nadia", week.from, week.to))!
    .classes;
  const c = mine.find((x) => x.state === "upcoming")!;
  const start = new Date(c.startsAt).getTime();
  const end = start + c.minutes * 60_000;
  assert.deepEqual(decideJoin(mine, c.id, start - 11 * 60_000), {
    ok: false,
    reason: "too-early",
    opensAt: new Date(start - 10 * 60_000),
  });
  assert.deepEqual(decideJoin(mine, c.id, start - 10 * 60_000), { ok: true });
  assert.deepEqual(decideJoin(mine, c.id, end + 29 * 60_000), { ok: true });
  assert.equal(decideJoin(mine, c.id, end + 30 * 60_000).ok, false);
  assert.equal(joinState(c.startsAt, c.minutes, start - 5 * 60_000), "armed");
  assert.equal(joinState(c.startsAt, c.minutes, start + 5 * 60_000), "live");
  assert.deepEqual(
    decideJoin(mine, nadia[0].id, start),
    { ok: false, reason: "not-yours" },
    "another teacher's class",
  );
  const learnerOnly = (await src.family.learner("s-farhana"))!.sessions;
  assert.deepEqual(
    decideJoin(mine, learnerOnly[0].id, start),
    { ok: false, reason: "not-yours" },
    "a class with a student they don't teach",
  );
});

test("the next class is the first one whose Join window has not closed", () => {
  const st: TeacherStudent = {
    id: "a",
    firstName: "A",
    lastName: "X",
    age: 9,
    adult: false,
    program: "monthly",
    courseId: "quran-hifz",
    group: null,
    level: null,
    daysPerWeek: 2,
    minutes: 40,
    zone: "America/Chicago",
  };
  const cls = (id: string, startsAt: string): TeacherClass => ({
    id,
    studentId: "a",
    courseId: "quran-hifz",
    startsAt,
    minutes: 40,
    kind: "regular",
    state: "upcoming",
    status: null,
  });
  const rows = scheduleRows(
    [
      cls("1", "2026-12-02T13:00:00Z"),
      cls("2", "2026-12-02T14:30:00Z"),
      cls("3", "2026-12-02T16:00:00Z"),
    ],
    [st],
  );
  // 15:00: class 1 ended at 13:40 (+30 = 14:10, closed); class 2 ends 15:10 (+30 = 15:40, still open).
  assert.equal(nextRow(rows, NOW.getTime())?.sessionId, "2");
  assert.equal(
    nextRow(rows, new Date("2026-12-02T15:41:00Z").getTime())?.sessionId,
    "3",
  );
  assert.equal(nextRow(rows, new Date("2026-12-02T17:11:00Z").getTime()), null);
});

test("roster attendance: only classes held for the student count; present, partial and a technical issue are attended", async () => {
  const { attendanceShare } = await import("./roster.ts");
  const c = (state: string, status: string | null) => ({ state, status }) as never;
  assert.deepEqual(
    attendanceShare([c("ended", "present"), c("ended", "student-absent"), c("ended", "teacher-no-show"), c("ended", "class-not-held"), c("ended", "technical-issue"), c("upcoming", null)]),
    { held: 3, attended: 2, percent: 67 },
  );
  assert.deepEqual(attendanceShare([c("upcoming", null)]), { held: 0, attended: 0, percent: null });
});

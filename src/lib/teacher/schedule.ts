import { timeIn, zoneLabelIn } from "../../components/portal/format.ts";
import type {
  TeacherClass,
  TeacherStudent,
} from "../../data/contracts/teaching.ts";
import { instantAt } from "../time-zone.ts";

/*
 * The teacher portal's time logic (portal Batch 5; plan §4.4 "DualClock
 * everywhere: Dhaka first, the student's zone beside it"). Pure, so the
 * tests can pin every case: the day line in Dhaka is not always the
 * student's day (7:30 AM Tuesday in Dhaka is 7:30 PM Monday in Chicago),
 * and the gap moves by an hour when North America changes its clocks.
 */

export const DHAKA = "Asia/Dhaka";

const weekday = (at: Date, zone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" }).format(
    at,
  );
const ymdIn = (at: Date, zone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);

/** One instant, for the teacher: Dhaka first, then the student's own time; the student's weekday only when it is not Dhaka's day. */
export type DualTime = {
  dhaka: string;
  student: string;
  studentDay: string | null;
};

export function dualTime(at: Date, studentZone: string): DualTime {
  return {
    dhaka: `${timeIn(at, DHAKA)} Dhaka`,
    student: `${timeIn(at, studentZone)} ${zoneLabelIn(studentZone, at)}`,
    studentDay:
      ymdIn(at, studentZone) === ymdIn(at, DHAKA)
        ? null
        : weekday(at, studentZone),
  };
}

/** "8:30 PM CT" or "Mon 8:30 PM CT" (when the student's day differs): the student's side of a DualTime, in one string. */
export const studentSide = (t: DualTime) =>
  t.studentDay ? `${t.studentDay} ${t.student}` : t.student;

/**
 * A line on the teacher's schedule: one class, or one group class (the Weekend program's students in the same
 * group at the same time are one class for the teacher, one session each in the data).
 */
export type ScheduleRow = {
  key: string;
  /** The first session's id: the one Join asks about. */
  sessionId: string;
  startsAt: string;
  minutes: number;
  kind: TeacherClass["kind"];
  state: TeacherClass["state"];
  group: string | null;
  courseId: TeacherClass["courseId"];
  students: TeacherStudent[];
  classes: TeacherClass[];
};

export function scheduleRows(
  classes: TeacherClass[],
  students: TeacherStudent[],
): ScheduleRow[] {
  const byId = new Map(students.map((s) => [s.id, s]));
  const rows = new Map<string, ScheduleRow>();
  for (const c of [...classes].sort((a, b) =>
    a.startsAt.localeCompare(b.startsAt),
  )) {
    const student = byId.get(c.studentId);
    if (!student) continue;
    const key = student.group ? `${c.startsAt}|${student.group}` : c.id;
    const row = rows.get(key);
    if (row) {
      row.students.push(student);
      row.classes.push(c);
      continue;
    }
    rows.set(key, {
      key,
      sessionId: c.id,
      startsAt: c.startsAt,
      minutes: c.minutes,
      kind: c.kind,
      state: c.state,
      group: student.group,
      courseId: c.courseId,
      students: [student],
      classes: [c],
    });
  }
  return [...rows.values()];
}

/** A calendar day in Dhaka, YYYY-MM-DD, as [from, to). */
export function dhakaDay(ymd: string): { ymd: string; from: Date; to: Date } {
  const [y, m, d] = ymd.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return {
    ymd,
    from: instantAt(DHAKA, "00:00", new Date(`${ymd}T12:00:00Z`)),
    to: instantAt(DHAKA, "00:00", new Date(`${next}T12:00:00Z`)),
  };
}

export const todayInDhaka = (now: Date) => ymdIn(now, DHAKA);

const addDays = (ymd: string, n: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/**
 * The Monday-to-Sunday week in Dhaka that a ?week= value (any YYYY-MM-DD in it) or, without one, today falls in.
 * An unreadable value means this week. Returns its seven days and the Mondays before and after.
 */
export function dhakaWeek(raw: string | string[] | undefined, now: Date) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const valid =
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T12:00:00Z`)) &&
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
  const anchor = valid ? value : todayInDhaka(now);
  const [y, m, d] = anchor.split("-").map(Number);
  const back = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const monday = addDays(anchor, -back);
  const days = Array.from({ length: 7 }, (_, i) =>
    dhakaDay(addDays(monday, i)),
  );
  return {
    monday,
    prev: addDays(monday, -7),
    next: addDays(monday, 7),
    days,
    from: days[0].from,
    to: days[6].to,
    isThisWeek: days.some((x) => x.ymd === todayInDhaka(now)),
  };
}

const DHAKA_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * A student's (or a group's) weekly class times, read from the coming regular classes: the Dhaka day and time,
 * and the student side ready to show: "Mon 7:30 PM CT" (the day only when it is not Dhaka's), or for a group in
 * several zones each different time once ("9:00 AM MT, 11:00 AM ET").
 */
export type WeeklySlot = {
  dhakaDay: string;
  dhakaTime: string;
  student: string;
};

/** Each different student-side time once (Denver and Phoenix are both "9:00 AM MT" in winter). */
export const studentSides = (at: Date, zones: string[]) =>
  [...new Set(zones.map((z) => studentSide(dualTime(at, z))))].join(", ");

export function weeklyPattern(
  classes: TeacherClass[],
  zones: string | string[],
): WeeklySlot[] {
  const list = typeof zones === "string" ? [zones] : zones;
  const seen = new Map<string, WeeklySlot>();
  for (const c of classes) {
    if (c.kind !== "regular") continue;
    const at = new Date(c.startsAt);
    const slot: WeeklySlot = {
      dhakaDay: weekday(at, DHAKA),
      dhakaTime: timeIn(at, DHAKA),
      student: studentSides(at, list),
    };
    const key = `${slot.dhakaDay} ${slot.dhakaTime}`;
    if (!seen.has(key)) seen.set(key, slot);
  }
  return [...seen.values()].sort(
    (a, b) =>
      DHAKA_ORDER.indexOf(a.dhakaDay) - DHAKA_ORDER.indexOf(b.dhakaDay) ||
      toMinutes(a.dhakaTime) - toMinutes(b.dhakaTime),
  );
}

function toMinutes(t: string): number {
  const m = /^(\d+):(\d+)\s*(AM|PM)$/.exec(t);
  if (!m) return 0;
  return ((Number(m[1]) % 12) + (m[3] === "PM" ? 12 : 0)) * 60 + Number(m[2]);
}

/** The teacher's next class that has not ended (the one Join is for), or null. */
export function nextRow(
  rows: ScheduleRow[],
  nowMs: number,
): ScheduleRow | null {
  return (
    rows.find(
      (r) => new Date(r.startsAt).getTime() + (r.minutes + 30) * 60_000 > nowMs,
    ) ?? null
  );
}

import type { AttendanceStatus, SessionState } from "../../data/contracts/schedule.ts";

/*
 * The teacher's roster facts (W-TCH-04.1; plan §4.4; parity audit, 3 Dec 2026). Attendance counts only the
 * classes that were held for the student: a class the teacher missed, or one not held, is never counted
 * against the student (the family pages use the same rule, src/lib/family/view.ts). Present, partial and a
 * technical issue count as attended.
 */

const NOT_THE_STUDENTS: (AttendanceStatus | null)[] = ["teacher-no-show", "class-not-held", null];
const ATTENDED: (AttendanceStatus | null)[] = ["present", "partial", "technical-issue"];

export function attendanceShare(classes: { state: SessionState; status: AttendanceStatus | null }[]) {
  const held = classes.filter((c) => c.state === "ended" && !NOT_THE_STUDENTS.includes(c.status));
  const attended = held.filter((c) => ATTENDED.includes(c.status)).length;
  return { held: held.length, attended, percent: held.length ? Math.round((attended * 100) / held.length) : null };
}

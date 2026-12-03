import type { CourseId } from "../../content/pricing.ts";

/*
 * Classes and attendance (spec §7C). Attendance is measured, never entered:
 * a session's status comes from the overlap of teacher and student in the
 * Zoom meeting, against thresholds read from settings (never hard-coded in a
 * page). The six statuses are the only attendance vocabulary.
 */

export const ATTENDANCE_STATUSES = [
  "present",
  "partial",
  "technical-issue",
  "student-absent",
  "teacher-no-show",
  "class-not-held",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** Calibrated after launch (spec §7C.2); admin settings in Batch 2. */
export type Thresholds = {
  /** Overlap at or above this share of the scheduled length: Present. */
  presentPercent: number;
  /** At or above this (and below Present): Partial; below it but above zero: Technical issue. */
  partialPercent: number;
  /** Minutes after the start before the admin is alerted about a teacher no-show. */
  noShowAlertMinutes: number;
};

export type SessionState = "upcoming" | "in_progress" | "ended";

export type ClassSession = {
  id: string;
  studentId: string;
  teacherId: string;
  /** null for the Weekend program (its own curriculum). */
  courseId: CourseId | null;
  /** Start, ISO 8601 UTC. */
  startsAt: string;
  /** Scheduled length. */
  minutes: number;
  kind: "regular" | "makeup";
  state: SessionState;
  /** null until the class has ended. */
  status: AttendanceStatus | null;
  /**
   * Teacher and student together in the meeting, in minutes (Zoom). Admin
   * and teacher views only: parents see the status and the class length
   * (owner, 27 Nov 2026).
   */
  overlapMinutes: number | null;
  /**
   * When each side was in the Zoom meeting (spec §7C OverlapBar, §7D.6 live board): admin views only, like
   * the minutes. null before the class starts; a side that never joined is null; `to` is null while that side
   * is still in the meeting. Live: from the Zoom webhook's join and leave events.
   */
  presence: Presence | null;
};

export type Interval = { from: string; to: string | null };
export type Presence = { teacher: Interval | null; student: Interval | null };

/** What the live board shows for a class right now (spec §7D.6 indicators), from its state and who has joined. */
export type LiveState =
  | { kind: "upcoming" }
  | { kind: "not-started" }
  | { kind: "running"; since: string }
  | { kind: "student-not-joined"; since: string }
  | { kind: "teacher-waiting"; since: string; noShow: boolean }
  | { kind: "ended" };

/** Pure: every adapter uses it. `noShow` once the student has waited `noShowAlertMinutes` past the start (settings, never hard-coded). */
export function liveStateOf(s: Pick<ClassSession, "state" | "startsAt" | "presence">, now: Date, t: Thresholds): LiveState {
  if (s.state === "upcoming") return { kind: "upcoming" };
  if (s.state === "ended") return { kind: "ended" };
  const here = (i: Interval | null | undefined) => !!i && i.to === null;
  const teacher = here(s.presence?.teacher);
  const student = here(s.presence?.student);
  if (teacher && student) {
    const later = [s.presence!.teacher!.from, s.presence!.student!.from].sort().at(-1)!;
    return { kind: "running", since: later };
  }
  if (teacher) return { kind: "student-not-joined", since: s.presence!.teacher!.from };
  if (student) {
    const late = now.getTime() - new Date(s.startsAt).getTime() >= t.noShowAlertMinutes * 60_000;
    return { kind: "teacher-waiting", since: s.presence!.student!.from, noShow: late };
  }
  return { kind: "not-started" };
}

export interface ScheduleRepo {
  thresholds(): Promise<Thresholds>;
  /** Sessions starting in [from, to), oldest first. */
  forStudent(studentId: string, from: Date, to: Date): Promise<ClassSession[]>;
  forTeacher(teacherId: string, from: Date, to: Date): Promise<ClassSession[]>;
  between(from: Date, to: Date): Promise<ClassSession[]>;
  /**
   * The class's Zoom join link (Batch 4, JoinClassButton). Asked for only by
   * the join action, after it has checked the class is the person's own and
   * inside its join window (src/lib/family/join.ts), so the link never sits
   * in a page. Live: the student's recurring meeting stored at enrolment
   * (spec §7.x "Create the class": created by the Zoom API or pasted by the
   * admin). The mock has no real meetings: null, and the portal says the step
   * is being set up.
   */
  meetingLink(sessionId: string): Promise<string | null>;
}

/** The status the overlap gives, with these thresholds (spec §7C.2). Pure: every adapter uses it. */
export function statusFromOverlap(
  facts: { teacherJoined: boolean; studentJoined: boolean; overlapMinutes: number; scheduledMinutes: number },
  t: Thresholds,
): AttendanceStatus {
  if (!facts.teacherJoined && !facts.studentJoined) return "class-not-held";
  if (facts.overlapMinutes <= 0) return facts.teacherJoined ? "student-absent" : "teacher-no-show";
  const percent = (facts.overlapMinutes / facts.scheduledMinutes) * 100;
  if (percent >= t.presentPercent) return "present";
  if (percent >= t.partialPercent) return "partial";
  return "technical-issue";
}

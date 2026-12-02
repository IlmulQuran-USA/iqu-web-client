import type { CourseId } from "../../content/pricing.ts";
import type { AttendanceStatus, SessionState } from "./schedule.ts";

/*
 * The teacher's own view (portal Batch 5; plan §4.4, reduced by owner
 * answer 6). Teachers keep Telegram and Google Sheets as their system of
 * record, so the portal shows only their schedule, their students and those
 * students' progress. It has no class record, no attendance entry and sends
 * no notification a bot already sends.
 *
 * This slice is the guard. Its types carry no family, guardian, email,
 * phone, city, billing, fee, help-with-fees or ledger field, and no Zoom
 * minutes (owner answer 8: minutes stay in the admin views), so a teacher
 * page cannot show what it never receives. Only students whose teacher is
 * the signed-in teacher, and only their classes with that teacher, are in it.
 * The teacher id comes from the session, never from the URL.
 */

/** A student as their teacher sees them. */
export type TeacherStudent = {
  id: string;
  firstName: string;
  lastName: string;
  age: number;
  adult: boolean;
  program: "monthly" | "weekend" | "summer";
  /** Monthly courses only; null for the Weekend program (its own curriculum). */
  courseId: CourseId | null;
  /** "Weekend group A" for the Weekend program; null otherwise. */
  group: string | null;
  /**
   * Quran level from the enrollment form (spec's four levels, e.g. "Reading the Qaidah"); null when the
   * form did not ask (Weekend) or the record has none. Live: the registration's quran_level.
   */
  level: string | null;
  daysPerWeek: number;
  /** Scheduled length of one class. */
  minutes: number;
  /** The student's own zone (IANA): every time is shown in it beside Dhaka. */
  zone: string;
};

/** One of the teacher's classes: no Zoom minutes. */
export type TeacherClass = {
  id: string;
  studentId: string;
  courseId: CourseId | null;
  startsAt: string;
  minutes: number;
  kind: "regular" | "makeup";
  state: SessionState;
  /** The status from Zoom once the class has ended; null before. */
  status: AttendanceStatus | null;
};

export type TeacherView = {
  /** The clock this view was built at (ISO). */
  now: string;
  teacher: { id: string; name: string; zone: string; courses: CourseId[] };
  /** Active students only, monthly first, then by first name. */
  students: TeacherStudent[];
  /** The teacher's classes with these students starting in [from, to), oldest first. */
  classes: TeacherClass[];
};

export interface TeachingRepo {
  /** The signed-in teacher's own view for [from, to); null when the teacher does not exist. */
  view(teacherId: string, from: Date, to: Date): Promise<TeacherView | null>;
  /**
   * One of the teacher's own students, or null when the student is not theirs (or does not exist). Pages
   * call this before they read anything else about a student (progress, classes).
   */
  student(teacherId: string, studentId: string): Promise<TeacherStudent | null>;
}

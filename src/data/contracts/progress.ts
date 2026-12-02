/*
 * Progress (portal Batch 3; plan §1.1 progress.ts, homework.ts, reports.ts):
 * Sabaq / Sabqi / Manzil for Quran courses (the course's own ranges for the
 * others), the teacher's remarks, homework and the monthly report cards.
 *
 * SOURCE PENDING (owner question, 27 Nov 2026): teachers keep Telegram and
 * Sheets and fill no class record in the portal (answer 6), so where
 * progress comes from is not decided: the /classformat posts, the per-teacher
 * Sheets, or admin entry. The mock invents it; the live adapter throws until
 * the owner decides. Pages read it only through this contract.
 */

export type ProgressTrack = {
  /** "Sabaq" (new lesson), "Sabqi" (recent revision), "Manzil" (older revision), or the course's own label ("Lesson"). */
  label: string;
  /** "Juz 8 · Al-Anfal 1–10" or "Lesson 14: the letter Ra". */
  current: string;
  /** Share of the course or the Juz done, 0–100, when it has one. */
  percent: number | null;
  /** One line, plain words (from the teacher). */
  note: string | null;
};

export type Remark = { id: string; at: string; teacher: string; text: string };

export type Homework = { id: string; title: string; detail: string; due: string; status: "due" | "submitted" | "reviewed"; feedback: string | null };

export type MonthlyReport = {
  id: string;
  /** "2026-11". */
  month: string;
  studentId: string;
  /** Classes held for the student that month, and attended (present, partial or technical issue). Sick and approved leave are not counted against it. */
  classes: number;
  attended: number;
  summary: string;
  nextTarget: string;
  teacher: string;
};

export type StudentProgress = {
  studentId: string;
  tracks: ProgressTrack[];
  /** Hifz only: Juz completed so far (1–30). */
  juzDone: number[] | null;
  remarks: Remark[];
  homework: Homework[];
  reports: MonthlyReport[];
};

export interface ProgressRepo {
  forStudent(studentId: string): Promise<StudentProgress | null>;
}

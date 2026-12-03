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
 *
 * Batch 4 adds the student portal's milestones and certificates here, and
 * homework an adult learner hands in (src/data/contracts/family.ts
 * HomeworkSubmission). A handed-in answer goes to our team, like a message
 * (owner, 2 Dec 2026; answer 7): see HomeworkSubmission for the live contract.
 * Where the homework itself comes from stays part of the open question.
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

/** A course certificate (Batch 4, spec §7D.3 Certificates): earned, or locked with what it takes and how far along she is. */
export type Certificate = {
  id: string;
  title: string;
  /** What it takes, in plain words. */
  criteria: string;
  status: "earned" | "locked";
  /** YYYY-MM-DD, earned only. */
  earnedOn: string | null;
  /** Locked only: how far along, e.g. 23 of 37 surahs. */
  progress: { done: number; of: number; unit: string } | null;
  /** Who signed it (earned) or checks it (locked). */
  teacher: string;
};

/** A step reached in the course (Batch 4, the milestone timeline): YYYY-MM-DD and what was reached. */
export type Milestone = { on: string; title: string };

/** The teacher's rating of one Tajweed skill (spec §7D.3 "Tajweed skills rubric with per-skill teacher ratings"). */
export type TajweedRating = "learning" | "improving" | "strong";
export type TajweedSkill = { skill: string; rating: TajweedRating; note: string | null };

export type StudentProgress = {
  studentId: string;
  tracks: ProgressTrack[];
  /** Hifz only: Juz completed so far (1–30). */
  juzDone: number[] | null;
  /** Quran-reading courses only (Noorani Qaidah, Nazirah, Hifz): the Tajweed rubric; null for the other courses. */
  tajweed: TajweedSkill[] | null;
  remarks: Remark[];
  homework: Homework[];
  reports: MonthlyReport[];
  /** Batch 4 (the student portal): oldest first. Empty when there is nothing to show yet. */
  milestones: Milestone[];
  certificates: Certificate[];
};

export interface ProgressRepo {
  forStudent(studentId: string): Promise<StudentProgress | null>;
}

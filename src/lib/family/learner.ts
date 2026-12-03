import type { FamilySession, HomeworkSubmission } from "../../data/contracts/family.ts";
import type { Homework } from "../../data/contracts/progress.ts";
import { joinState } from "./join.ts";
import { attended } from "./view.ts";

/*
 * The adult learner's own small rules (portal Batch 4). Pure.
 */

/** The class to show as "next": the first whose join window has not closed (a class running late still counts). */
export function nextClass<T extends Pick<FamilySession, "startsAt" | "minutes">>(sessions: T[], nowMs: number): T | null {
  return [...sessions].sort((a, b) => a.startsAt.localeCompare(b.startsAt)).find((s) => joinState(s.startsAt, s.minutes, nowMs) !== "ended") ?? null;
}

export type HomeworkItem = Homework & { submission: HomeworkSubmission | null };

/** Her homework with what she handed in this session: a due item she answered shows as handed in. Newest due date first. */
export function homeworkWith(items: Homework[], submissions: HomeworkSubmission[]): HomeworkItem[] {
  return items
    .map((h) => {
      const submission = submissions.find((s) => s.homeworkId === h.id) ?? null;
      return { ...h, status: submission && h.status === "due" ? ("submitted" as const) : h.status, submission };
    })
    .sort((a, b) => b.due.localeCompare(a.due));
}

/** How far back handed-in and checked homework is listed (W-STU-05.4; plan §4.2: "history = past one month"). */
export const HOMEWORK_HISTORY_DAYS = 31;

/**
 * Homework still to do, whatever its date, and handed-in or checked homework due in the last month (today is
 * YYYY-MM-DD in her zone). Older work drops out of the lists; it stays in the monthly reports.
 */
export function recentHomework<T extends Pick<Homework, "due" | "status">>(items: T[], today: string): T[] {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - HOMEWORK_HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10);
  return items.filter((h) => h.status === "due" || h.due >= from);
}

/** Classes she attended (present, partial or a technical issue) in the data she can see. */
export const classesCompleted = (sessions: FamilySession[]) => sessions.filter(attended).length;

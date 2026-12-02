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

/** Classes she attended (present, partial or a technical issue) in the data she can see. */
export const classesCompleted = (sessions: FamilySession[]) => sessions.filter(attended).length;

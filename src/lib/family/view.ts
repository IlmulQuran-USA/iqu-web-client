import type { FamilySession, FamilyView } from "../../data/contracts/family.ts";
import { dayText } from "./billing.ts";

/*
 * Small rules the family pages share (portal Batch 3). Pure. Dates are the
 * family's own calendar days (their zone), as every date on their screens.
 */

const DAY = 86_400_000;

/** YYYY-MM-DD in a zone. */
export function ymdIn(zone: string, at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Attended: present, partial or a technical issue. Held for the child: everything except a class the teacher missed or that was not held. */
export const wasHeld = (s: FamilySession) => s.state === "ended" && s.status !== "class-not-held" && s.status !== "teacher-no-show";
export const attended = (s: FamilySession) => s.status === "present" || s.status === "partial" || s.status === "technical-issue";

export function monthStats(sessions: FamilySession[], month: string, zone: string): { held: number; attended: number } {
  const inMonth = sessions.filter((s) => ymdIn(zone, new Date(s.startsAt)).slice(0, 7) === month);
  return { held: inMonth.filter(wasHeld).length, attended: inMonth.filter(attended).length };
}

/** A child of this family, or null (the page then 404s): an id from the URL is only ever looked up inside the family's own view. */
export function childOf(view: FamilyView, id: string) {
  return view.children.find((c) => c.id === id) ?? null;
}

export type Attention = { id: string; text: string; href: string; link: string };

/**
 * "Needs your attention" (plan §4.3): a class the teacher missed in the last
 * two weeks (and its make-up), a class that was not held, the Friday check
 * waiting for an answer, a reply from our team not yet read. Payment problems
 * come from the billing rules (src/lib/family/billing.ts). Empty: the box is
 * not shown at all.
 */
export function attentionItems(view: FamilyView, now: Date, zone: string, fmt: { day: (iso: string) => string; time: (iso: string) => string }): Attention[] {
  const out: Attention[] = [];
  const name = (id: string) => view.children.find((c) => c.id === id)?.firstName ?? "Your child";
  for (const s of view.sessions) {
    if (s.state !== "ended" || now.getTime() - new Date(s.startsAt).getTime() > 14 * DAY) continue;
    if (s.status !== "teacher-no-show" && s.status !== "class-not-held") continue;
    const makeup = view.sessions.find((m) => m.studentId === s.studentId && m.kind === "makeup" && m.startsAt > s.startsAt);
    const what = s.status === "teacher-no-show" ? "the teacher could not come" : "the class was not held";
    const then = makeup
      ? `A make-up class ${makeup.state === "ended" ? "was held" : "is booked"} on ${fmt.day(makeup.startsAt)} at ${fmt.time(makeup.startsAt)}.`
      : "Our team will contact you about a make-up class.";
    out.push({ id: `missed-${s.id}`, text: `${name(s.studentId)}’s class on ${fmt.day(s.startsAt)}: ${what}. ${then}`, href: `/p/children/${s.studentId}#classes`, link: `See ${name(s.studentId)}’s classes` });
  }
  for (const c of view.confirmations) if (!c.answer) out.push({ id: `week-${c.week}`, text: `Were the classes in the week of ${dayText(c.from)} right? One tap to confirm, or tell us what was wrong.`, href: `/p/confirm/${c.week}`, link: "Answer" });
  const unreadReplies = view.notices.filter((n) => n.kind === "message" && !n.read);
  if (unreadReplies.length) out.push({ id: "replies", text: `Our team replied to your message${unreadReplies.length > 1 ? "s" : ""}.`, href: unreadReplies[0].href ?? "/p/messages", link: "Read the reply" });
  return out;
}

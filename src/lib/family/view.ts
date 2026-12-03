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

const addDaysYmd = (ymd: string, n: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/**
 * The Monday-to-Sunday week on screen in /s/schedule, in the learner's own zone (W-STU-02.2; parity audit,
 * 3 Dec 2026). `raw` is ?week=YYYY-MM-DD (any day of the week); anything else is this week. `prev`/`next`
 * are null when no class lies before or after the week, so the pager never leads to an empty page.
 */
export function weekOf(raw: string | string[] | undefined, zone: string, now: Date, sessions: FamilySession[]) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const valid = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
  const today = ymdIn(zone, now);
  const anchor = valid ? value : today;
  const [y, m, d] = anchor.split("-").map(Number);
  const monday = addDaysYmd(anchor, -((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7));
  const sunday = addDaysYmd(monday, 6);
  const days = sessions.map((s) => ymdIn(zone, new Date(s.startsAt)));
  return {
    monday,
    sunday,
    isThisWeek: today >= monday && today <= sunday,
    inWeek: sessions.filter((_, i) => days[i] >= monday && days[i] <= sunday),
    prev: days.some((x) => x < monday) ? addDaysYmd(monday, -7) : null,
    next: days.some((x) => x > sunday) ? addDaysYmd(monday, 7) : null,
  };
}

/** Attended: present, partial or a technical issue. Held for the child: everything except a class the teacher missed or that was not held. */
export const wasHeld = (s: FamilySession) => s.state === "ended" && s.status !== "class-not-held" && s.status !== "teacher-no-show";
export const attended = (s: FamilySession) => s.status === "present" || s.status === "partial" || s.status === "technical-issue";

/** How many absences in a row flag a child (admin "absences" flag; parent "Needs your attention"). */
export const ABSENCES_IN_A_ROW = 3;

/** The child's run of "student absent" among the latest held classes, counted back from the latest one. */
export function absencesInARow(sessions: FamilySession[]): number {
  const held = sessions.filter(wasHeld).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  let run = 0;
  for (let i = held.length - 1; i >= 0 && held[i].status === "student-absent"; i--) run++;
  return run;
}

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
  // W-PAR-01.3 (parity audit, 3 Dec 2026): the child missed their last classes in a row. The same rule as
  // the admin "absences" flag: three or more. Only classes that were held count (a class the teacher
  // missed, or one not held, is never counted against the child), and it ends with the latest one.
  for (const c of view.children) {
    const run = absencesInARow(view.sessions.filter((s) => s.studentId === c.id));
    if (run >= ABSENCES_IN_A_ROW) {
      out.unshift({
        id: `absences-${c.id}`,
        text: `${c.firstName} missed the last ${run} classes in a row. If something is getting in the way, please tell us. We are glad to help.`,
        href: `/p/messages/new?child=${c.id}`,
        link: "Message our team",
      });
    }
  }
  for (const c of view.confirmations) if (!c.answer) out.push({ id: `week-${c.week}`, text: `Were the classes in the week of ${dayText(c.from)} right? One tap to confirm, or tell us what was wrong.`, href: `/p/confirm/${c.week}`, link: "Answer" });
  const unreadReplies = view.notices.filter((n) => n.kind === "message" && !n.read);
  if (unreadReplies.length) out.push({ id: "replies", text: `Our team replied to your message${unreadReplies.length > 1 ? "s" : ""}.`, href: unreadReplies[0].href ?? "/p/messages", link: "Read the reply" });
  return out;
}

import type { Thread } from "../../data/contracts/admin.ts";
import type { BillingAccount } from "../../data/contracts/billing.ts";
import type { FamilySession, Notice, WeekConfirmation } from "../../data/contracts/family.ts";
import type { Student } from "../../data/contracts/people.ts";
import type { MonthlyReport } from "../../data/contracts/progress.ts";
import { dayText, monthLong, onTheFirst, usd } from "./billing.ts";

/*
 * The family's notices (spec §7D.7, the bell): class changes, missed classes,
 * payments, reports and replies from our team. In the mock they are derived
 * from the family's own data; the live adapter reads a notifications table
 * with the same shape. Pure: the caller passes "now" and the family's zone.
 * Newest first. Nothing here is sent anywhere (no WhatsApp, no Telegram).
 */

const DAY = 86_400_000;

export type NoticeInput = {
  now: Date;
  zone: string;
  children: Pick<Student, "id" | "firstName">[];
  sessions: FamilySession[];
  billing: BillingAccount | null;
  threads: Thread[];
  confirmations: WeekConfirmation[];
  reports: MonthlyReport[];
  read: string[];
  /** An adult learner's own notices (Batch 4): worded to her ("Your class…") and linking into /s. */
  self?: boolean;
};

function dayIn(iso: string, zone: string): string {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).formatToParts(new Date(iso));
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month").slice(0, 3)}`;
}

function timeIn(iso: string, zone: string): string {
  const t = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\s/g, " ");
  const generic = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortGeneric" }).formatToParts(new Date(iso)).find((p) => p.type === "timeZoneName")?.value ?? "";
  return `${t} ${generic.replace(/^([ECMPA])[SD]T$/, "$1T")}`;
}

export function buildNotices(x: NoticeInput): Notice[] {
  const out: Omit<Notice, "read">[] = [];
  const name = (id: string) => x.children.find((c) => c.id === id)?.firstName ?? "Your child";
  const self = x.self === true;
  const base = self ? "/s" : "/p";
  const whose = (id: string) => (self ? "Your" : `${name(id)}’s`);
  const classesOf = (id: string) => (self ? "/s/schedule" : `/p/children/${id}`);
  const since = x.now.getTime() - 30 * DAY;
  const recent = (iso: string) => new Date(iso).getTime() >= since && new Date(iso).getTime() <= x.now.getTime();

  for (const s of x.sessions) {
    if (s.state === "ended" && recent(s.startsAt) && s.status && ["teacher-no-show", "class-not-held", "student-absent"].includes(s.status)) {
      const makeup = x.sessions.find((m) => m.studentId === s.studentId && m.kind === "makeup" && m.startsAt > s.startsAt);
      const who = self ? "you" : name(s.studentId);
      const when = `${dayIn(s.startsAt, x.zone)} at ${timeIn(s.startsAt, x.zone)}`;
      const title =
        s.status === "teacher-no-show"
          ? `${whose(s.studentId)} teacher missed the class on ${dayIn(s.startsAt, x.zone)}`
          : s.status === "class-not-held"
            ? `${whose(s.studentId)} class on ${dayIn(s.startsAt, x.zone)} was not held`
            : `${self ? "You" : who} missed the class on ${dayIn(s.startsAt, x.zone)}`;
      const text =
        s.status === "student-absent"
          ? `The class on ${when} was held, but ${who} didn’t join. If something went wrong, please let us know.`
          : makeup
            ? `We are sorry. A make-up class is booked for ${dayIn(makeup.startsAt, x.zone)} at ${timeIn(makeup.startsAt, x.zone)}.`
            : "We are sorry. Our team will contact you about a make-up class.";
      out.push({ id: `n-missed-${s.id}`, at: new Date(new Date(s.startsAt).getTime() + s.minutes * 60_000).toISOString(), kind: "missed_class", title, text, href: classesOf(s.studentId) });
    }
    if (s.kind === "makeup") {
      const booked = new Date(new Date(s.startsAt).getTime() - 3 * DAY).toISOString();
      if (recent(booked)) out.push({ id: `n-makeup-${s.id}`, at: booked, kind: "class_change", title: self ? "Make-up class booked" : `Make-up class for ${name(s.studentId)}`, text: `${dayIn(s.startsAt, x.zone)} at ${timeIn(s.startsAt, x.zone)}, ${s.minutes} minutes.`, href: classesOf(s.studentId) });
    }
  }

  const b = x.billing;
  if (b) {
    for (const p of b.payments) {
      const at = `${p.on}T15:00:00.000Z`;
      if (!recent(at)) continue;
      if (p.status === "paid") out.push({ id: `n-paid-${p.id}`, at, kind: "payment", title: `Payment received: ${usd(p.amountCents)}`, text: `Tuition for ${monthLong(p.month)}. Your receipt is on the billing page.`, href: `${base}/billing` });
      if (p.status === "failed") out.push({ id: `n-failed-${p.id}`, at, kind: "payment", title: "A payment didn’t go through", text: `Tuition for ${monthLong(p.month)}: ${usd(p.amountCents)}. See what to do next on the billing page.`, href: `${base}/billing` });
    }
    if (b.nextChargeOn && b.monthlyCents > 0) {
      const on = onTheFirst(b.nextChargeOn);
      const remind = new Date(`${on}T15:00:00.000Z`).getTime() - 7 * DAY;
      if (remind <= x.now.getTime() && remind >= since) out.push({ id: `n-remind-${on}`, at: new Date(remind).toISOString(), kind: "payment", title: `Next payment on ${dayText(on)}`, text: `${usd(b.monthlyCents)} for your ${self ? "" : "family’s "}tuition.`, href: `${base}/billing` });
    }
  }

  for (const r of x.reports) {
    const at = `${onTheFirst(`${r.month}-02`)}T14:00:00.000Z`;
    if (recent(at)) out.push({ id: `n-report-${r.id}`, at, kind: "report", title: `${whose(r.studentId)} ${monthLong(r.month)} report is ready`, text: `From ${r.teacher}.`, href: `${base}/reports/${r.id}` });
  }

  for (const t of x.threads) {
    for (const m of t.messages) if (m.from === "admin" && recent(m.at)) out.push({ id: `n-msg-${t.id}-${m.id}`, at: m.at, kind: "message", title: "Reply from our team", text: t.subject, href: `${base}/messages/${t.id}` });
  }

  for (const c of x.confirmations) {
    if (c.answer) continue;
    const at = `${c.to}T23:00:00.000Z`;
    if (recent(at)) out.push({ id: `n-week-${c.week}`, at, kind: "class_change", title: `Were the classes in the week of ${dayText(c.from)} right?`, text: `${dayText(c.from)} to ${dayText(c.to)}. One tap to confirm, or tell us what was wrong.`, href: `/p/confirm/${c.week}` });
  }

  const read = new Set(x.read);
  return out.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id)).map((n) => ({ ...n, read: read.has(n.id) }));
}

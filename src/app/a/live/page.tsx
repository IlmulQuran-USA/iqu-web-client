import { AttendanceStatusBadge } from "@/components/portal/AttendanceStatusBadge";
import { AppShell } from "@/components/portal/AppShell";
import { dayIn } from "@/components/portal/days";
import { longDateIn, timeWithZone } from "@/components/portal/format";
import { getData, type ClassSession, type Student, type Thresholds } from "@/data";
import { liveStateOf, type LiveState } from "@/data/contracts/schedule";
import { LiveRefresh } from "@/components/admin/LiveRefresh";
import { OverlapBar } from "@/components/admin/OverlapBar";
import { requireArea } from "@/lib/auth/viewer";
import { pageMetadata } from "@/lib/metadata";
import { cn } from "@/lib/cn";
import { CopyButton } from "@/components/ui/CopyButton";
import Link from "next/link";

/*
 * /a/live: the admin's landing screen (spec §7D.6 "Live board", wireframe
 * A1). Batch 1: the day strip and today's classes grouped by teacher, each
 * with its state, read from the data layer. Times in Central Time (CT), with
 * the label. Batch 2: per class, Details (the facts Zoom measured, read only:
 * scheduled length, minutes together, share, status) and Contact (a WhatsApp
 * text for the teacher, copied and sent by hand; nothing is sent from here),
 * plus a link to Flags. Nothing on this board marks attendance (spec §7C).
 * Parity audit (3 Dec 2026): the live indicators of spec §7D.6 (running, student not joined, teacher no-show
 * with "waiting since", not started, completed with its minutes), the OverlapBar in Details, and a refresh
 * every 30 seconds while the tab is visible.
 */

export const instant = false;

export const metadata = pageMetadata({
  title: "Live board",
  description: "Today's classes as they happen.",
  path: "/a/live",
  robots: { index: false, follow: false },
});

const ZONE = "America/Chicago";

const chip = "inline-flex min-h-7 items-center gap-1.5 rounded-chip px-2.5 text-ui font-medium tabular-nums";
const minsSince = (iso: string, now: Date) => Math.max(1, Math.round((now.getTime() - Date.parse(iso)) / 60_000));

/** The live indicator (spec §7D.6): what Zoom says right now, in words, never colour alone. */
function LiveChip({ live, now }: { live: LiveState; now: Date }) {
  switch (live.kind) {
    case "running":
      return <span className={cn(chip, "bg-info-tint text-info")}>Running · {minsSince(live.since, now)} min</span>;
    case "student-not-joined":
      return <span className={cn(chip, "bg-danger-tint text-danger")}>Student not joined · teacher waiting {minsSince(live.since, now)} min</span>;
    case "teacher-waiting":
      return live.noShow ? (
        <span className={cn(chip, "bg-danger-tint text-danger")}>Teacher no-show · student waiting since {timeWithZone(new Date(live.since), ZONE)}</span>
      ) : (
        <span className={cn(chip, "bg-warning-tint text-warning")}>Student waiting for the teacher · {minsSince(live.since, now)} min</span>
      );
    case "not-started":
      return <span className={cn(chip, "bg-warning-tint text-warning")}>Not started</span>;
    default:
      return <span className="text-ui text-ink-muted">Upcoming</span>;
  }
}

function SessionLine({ s, student, now, thresholds }: { s: ClassSession; student: Student | undefined; now: Date; thresholds: Thresholds }) {
  const start = new Date(s.startsAt);
  const name = student ? `${student.firstName} ${student.lastName}` : "Student";
  const live = liveStateOf(s, now, thresholds);
  const contact = `As-salamu alaykum. Your ${timeWithZone(start, ZONE)} class with ${name} ${s.state === "ended" ? "did not take place" : "is due now"}. Please join, or tell us if something is wrong. JazakAllahu khairan, Ilm-Ul-Quran USA`;
  // The teacher is the one to nudge when they are not in the meeting; a missing student is the family's call (Flags).
  const teacherMissing = live.kind === "teacher-waiting" || live.kind === "not-started" || (s.state === "ended" && s.status === "teacher-no-show");
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
      <span className="min-w-0">
        <span className="font-medium text-ink">{name}</span>
        <span className="text-ink-muted"> · {timeWithZone(start, ZONE)} · {s.minutes} min</span>
        {s.kind === "makeup" ? <span className="text-ink-muted"> · make-up</span> : null}
      </span>
      {s.state === "ended" && s.status ? (
        <span className="flex flex-wrap items-center gap-2">
          <AttendanceStatusBadge status={s.status} />
          {s.overlapMinutes ? <span className="text-ui text-ink-muted">Completed · {s.overlapMinutes} min</span> : null}
        </span>
      ) : (
        <LiveChip live={live} now={now} />
      )}
      <span className="flex basis-full flex-wrap items-center gap-2">
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-ui text-link underline-offset-2 hov:underline">Details</summary>
          <dl className="mt-1 mb-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Scheduled", `${s.minutes} min`],
              ["Together (Zoom)", s.overlapMinutes === null ? "—" : `${s.overlapMinutes} min`],
              ["Share", s.overlapMinutes === null ? "—" : `${Math.round((s.overlapMinutes / s.minutes) * 100)}%`],
              ["Status", s.status ? s.status.replace(/-/g, " ") : s.state === "in_progress" ? "running" : "not started"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-input bg-surface-2 px-3 py-2">
                <dt className="text-ui-xs text-ink-muted">{k}</dt>
                <dd className="text-ui text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          {s.presence ? <OverlapBar startsAt={s.startsAt} minutes={s.minutes} presence={s.presence} now={now} zone={ZONE} /> : null}
          <p className="mb-2 text-ui-xs text-ink-muted">Measured by Zoom; join and leave times as Zoom reported them; read only.</p>
        </details>
        {teacherMissing ? <CopyButton value={contact} label={`message to the teacher about ${name}`} /> : null}
      </span>
    </li>
  );
}

export default async function LiveBoardPage() {
  const viewer = await requireArea("a", "/a/live");
  const data = getData();
  const now = new Date();
  const today = dayIn(ZONE, now);
  const [sessions, teachers, students, thresholds, snap] = await Promise.all([
    data.schedule.between(today.from, today.to),
    data.people.teachers(),
    data.people.students(),
    data.schedule.thresholds(),
    data.admin.snapshot(),
  ]);
  const openFlags = snap.flags.filter((f) => !f.resolved).length;
  const studentById = new Map(students.map((s) => [s.id, s]));

  const completed = sessions.filter((s) => s.state === "ended" && (s.status === "present" || s.status === "partial" || s.status === "technical-issue")).length;
  const running = sessions.filter((s) => s.state === "in_progress").length;
  const failed = sessions.filter((s) => s.status === "teacher-no-show" || s.status === "class-not-held").length;
  const tiles = [
    { label: "Scheduled today", value: sessions.length },
    { label: "Completed", value: completed },
    { label: "Running now", value: running },
    { label: "Failed", value: failed },
  ];

  return (
    <AppShell area="a" title="Live board" current="/a/live" account={viewer} preview={data.mode === "mock"} admin={{ openFlags }}>
      <LiveRefresh />
      <h1 className="font-display text-display-md font-medium text-ink">Live board</h1>
      <p className="mt-2 text-body text-ink-body">
        {longDateIn(now, ZONE)} · times in Central Time (CT) · updates every 30 seconds ·{" "}
        <Link href="/a/flags" className="inline-flex min-h-11 min-w-11 items-center text-link underline underline-offset-2">
          Flags
        </Link>
      </p>

      <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-card bg-surface p-5">
            <dt className="text-ui text-ink-muted">{t.label}</dt>
            <dd className={cn("mt-1 font-display text-display-md font-medium tabular-nums", t.label === "Failed" && t.value > 0 ? "text-danger" : "text-ink")}>
              {t.value}
            </dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-12 text-heading-lg text-ink">By teacher</h2>
      <ul className="mt-4 grid gap-4 lg:grid-cols-2">
        {teachers.map((t) => {
          const mine = sessions.filter((s) => s.teacherId === t.id);
          return (
            <li key={t.id} className="rounded-card border border-rule p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-sans text-body font-medium text-ink">{t.name}</h3>
                <span className="text-ui text-ink-muted">
                  {t.status === "setup" ? "Setting up · Zoom not linked" : mine.length ? `${mine.length} ${mine.length === 1 ? "class" : "classes"}` : "No class today"}
                </span>
              </div>
              {mine.length ? (
                <ul className="mt-2 divide-y divide-rule text-ui">
                  {mine.map((s) => (
                    <SessionLine key={s.id} s={s} student={studentById.get(s.studentId)} now={now} thresholds={thresholds} />
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </AppShell>
  );
}

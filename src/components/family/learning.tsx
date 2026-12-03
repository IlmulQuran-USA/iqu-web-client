import { AttendanceStatusDot, attendanceLabel } from "@/components/portal/AttendanceStatusBadge";
import { dateIn } from "@/components/portal/format";
import { ATTENDANCE_STATUSES, type AttendanceStatus } from "@/data/contracts/schedule";
import type { FamilySession } from "@/data/contracts/family";
import type { Homework, ProgressTrack, Remark, TajweedRating, TajweedSkill } from "@/data/contracts/progress";
import { juzRange } from "@/content/juz";
import { dayText } from "@/lib/family/billing";
import { cn } from "@/lib/cn";

/*
 * Progress and attendance for a family (portal Batch 3). Server components.
 * Progress is SOURCE PENDING (src/data/contracts/progress.ts): the pages say
 * so in the preview. Attendance is the six statuses only, each an icon in its
 * soft tint with its name for screen readers, and a legend in words.
 */

export function Tracks({ tracks }: { tracks: ProgressTrack[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {tracks.map((t) => (
        <div key={t.label} className="rounded-card bg-surface-2 p-4">
          <dt className="text-ui font-medium text-ink-muted">{t.label}</dt>
          <dd className="mt-1">
            <span className="block text-body font-medium text-ink">{t.current}</span>
            {t.percent !== null ? (
              <span className="mt-3 block">
                <span className="block h-1.5 overflow-hidden rounded-pill bg-rule" aria-hidden="true">
                  <span className="block h-full rounded-pill bg-ink" style={{ width: `${t.percent}%` }} />
                </span>
                <span className="mt-1 block text-ui-sm text-ink-muted tabular-nums">{t.percent}% of this part done</span>
              </span>
            ) : null}
            {t.note ? <span className="mt-2 block text-ui text-ink-body">{t.note}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Hifz only: the 30 juz, memorised ones filled. Numbered from 1 to 30, read in order by screen readers. */
export function JuzGrid({ done, current }: { done: number[]; current: number | null }) {
  const set = new Set(done);
  return (
    <div>
      <p className="text-body text-ink">
        <span className="font-medium tabular-nums">{done.length} of 30</span> juz memorised
        {current ? (
          <>
            {" "}
            · working on <span className="font-medium">Juz {current}</span>
          </>
        ) : null}
      </p>
      {/* W-STU-04.3 (parity audit, 3 Dec 2026): what the juz covers, the surah range only until the progress source is decided. */}
      {current && juzRange(current) ? <p className="mt-1 text-ui text-ink-muted">{juzRange(current)}</p> : null}
      <ol aria-label="Juz memorised" className="mt-3 grid grid-cols-10 gap-1">
        {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => {
          const isDone = set.has(n);
          const isCurrent = n === current;
          return (
            <li
              key={n}
              className={cn(
                "flex aspect-square items-center justify-center rounded-chip text-ui-xs tabular-nums",
                isDone ? "bg-ink font-medium text-paper" : isCurrent ? "border-2 border-ink text-ink" : "bg-surface text-ink-muted",
              )}
            >
              {n}
              <span className="sr-only">
                {isDone ? ", memorised" : isCurrent ? ", in progress" : ""}
                {isDone || isCurrent ? `: ${juzRange(n)}` : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <p aria-hidden="true" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-ui-sm text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-chip bg-ink" /> Memorised
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-chip border-2 border-ink" /> In progress
        </span>
      </p>
    </div>
  );
}

const RATING: Record<TajweedRating, { label: string; steps: number }> = {
  learning: { label: "Still learning", steps: 1 },
  improving: { label: "Improving", steps: 2 },
  strong: { label: "Strong", steps: 3 },
};

/**
 * The Tajweed rubric (spec §7D.3: per-skill teacher ratings; W-STU-04.4, parity audit 3 Dec 2026), for the
 * Quran-reading courses. Each rating is its words plus a quiet three-step bar in ink (no status colour: a rating is
 * not a status). Source pending, like all progress.
 */
export function TajweedRubric({ skills }: { skills: TajweedSkill[] }) {
  return (
    <dl className="divide-y divide-rule">
      {skills.map((s) => {
        const r = RATING[s.rating];
        return (
          <div key={s.skill} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 py-3 first:pt-0 last:pb-0">
            <dt className="min-w-0 text-body text-ink">
              {s.skill}
              {s.note ? <span className="mt-0.5 block text-ui text-ink-muted">{s.note}</span> : null}
            </dt>
            <dd className="flex min-h-7 items-center gap-2 text-ui font-medium whitespace-nowrap text-ink">
              <span aria-hidden="true" className="flex gap-0.5">
                {[1, 2, 3].map((n) => (
                  <span key={n} className={cn("h-1.5 w-4 rounded-pill", n <= r.steps ? "bg-ink" : "bg-rule")} />
                ))}
              </span>
              {r.label}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function Remarks({ remarks, zone }: { remarks: Remark[]; zone: string }) {
  return (
    <ul className="space-y-4">
      {remarks.map((r) => (
        <li key={r.id}>
          <figure>
            <blockquote className="max-w-measure text-body text-pretty text-ink">{r.text}</blockquote>
            <figcaption className="mt-1 text-ui text-ink-muted">
              {r.teacher} · {dateIn(new Date(r.at), zone)}
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}

export const HW_LABEL: Record<Homework["status"], { text: string; tone: string }> = {
  due: { text: "To do", tone: "bg-warning-tint text-warning" },
  submitted: { text: "Handed in", tone: "bg-info-tint text-info" },
  reviewed: { text: "Checked by the teacher", tone: "bg-success-tint text-success" },
};

export function HomeworkList({ items }: { items: Homework[] }) {
  return (
    <ul className="divide-y divide-rule">
      {items.map((h) => (
        <li key={h.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="font-medium text-ink">{h.title}</p>
            <span className={cn("inline-flex items-center rounded-chip px-2 py-0.5 text-ui-sm font-medium", HW_LABEL[h.status].tone)}>{HW_LABEL[h.status].text}</span>
          </div>
          <p className="mt-1 max-w-measure text-ui text-ink-body">{h.detail}</p>
          <p className="mt-1 text-ui-sm text-ink-muted">Due {dayText(h.due)}</p>
          {h.feedback ? <p className="mt-2 max-w-measure rounded-card bg-surface-2 px-3 py-2 text-ui text-ink-body">Teacher’s note: {h.feedback}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** The legend in words (colour never carries the meaning alone). */
export function StatusLegend({ only }: { only?: AttendanceStatus[] }) {
  const list = only?.length ? ATTENDANCE_STATUSES.filter((s) => only.includes(s)) : ATTENDANCE_STATUSES;
  return (
    <ul aria-label="What the marks mean" className="flex flex-wrap gap-x-4 gap-y-2 text-ui-sm text-ink-body">
      {list.map((s) => (
        <li key={s} className="inline-flex items-center gap-1.5">
          <AttendanceStatusDot status={s} className="size-5" />
          <span aria-hidden="true">{attendanceLabel(s)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * One child's month as a calendar (Monday first), in the family's zone. A
 * class day shows its status (or "upcoming"); other days are blank. Seven
 * columns fit a 375 px phone without sideways scroll.
 */
export function MonthCalendar({ month, sessions, zone, today, caption }: { month: string; sessions: FamilySession[]; zone: string; today: string; caption: string }) {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const ymdOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const byDay = new Map<string, FamilySession[]>();
  for (const s of sessions) {
    const d = ymdOf(s.startsAt);
    if (d.slice(0, 7) === month) byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const heads = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <table className="w-full table-fixed border-separate border-spacing-1 text-center">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          {heads.map((h) => (
            <th key={h} scope="col" className="pb-1 text-ui-xs font-medium text-ink-muted">
              <abbr title={h} className="no-underline">
                {h.slice(0, 1)}
                <span className="hidden sm:inline">{h.slice(1)}</span>
              </abbr>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((w, i) => (
          <tr key={i}>
            {w.map((d, j) => {
              if (d === null) return <td key={j} />;
              const ymd = `${month}-${String(d).padStart(2, "0")}`;
              const list = byDay.get(ymd) ?? [];
              const isToday = ymd === today;
              return (
                <td key={j} className={cn("h-14 rounded-chip align-top", list.length ? "bg-surface-2" : "", isToday && "outline-2 -outline-offset-2 outline-ink")}>
                  <span className={cn("block pt-1 text-ui-xs tabular-nums", list.length ? "font-medium text-ink" : "text-ink-muted")}>
                    {d}
                    {isToday ? <span className="sr-only"> (today)</span> : null}
                  </span>
                  <span className="mt-0.5 flex flex-wrap justify-center gap-0.5">
                    {list.map((s) =>
                      s.status ? (
                        <AttendanceStatusDot key={s.id} status={s.status} />
                      ) : (
                        <span key={s.id} className="inline-flex size-6 items-center justify-center rounded-pill border border-dashed border-field-border">
                          <span className="sr-only">{s.state === "in_progress" ? "In class now" : s.state === "ended" ? "Class being checked" : "Upcoming class"}</span>
                        </span>
                      ),
                    )}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** This week, Monday to Sunday, in the family's zone: each class day with its status (or upcoming). */
export function WeekStrip({ sessions, zone, today, label }: { sessions: FamilySession[]; zone: string; today: string; label: string }) {
  const ymdOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  const t = new Date(`${today}T12:00:00Z`);
  const monday = new Date(t.getTime() - ((t.getUTCDay() + 6) % 7) * 86_400_000);
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10));
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <ol aria-label={label} className="grid grid-cols-7 gap-1 text-center">
      {days.map((d, i) => {
        const list = sessions.filter((s) => ymdOf(s.startsAt) === d);
        return (
          <li key={d} className={cn("flex flex-col items-center gap-1 rounded-chip py-1.5", d === today && "outline-2 -outline-offset-2 outline-ink")}>
            <span className="text-ui-xs text-ink-muted">
              {names[i].slice(0, 1)}
              <span className="sr-only">
                {names[i].slice(1)} {Number(d.slice(8, 10))}
                {d === today ? " (today)" : ""}
              </span>
            </span>
            {list.length ? (
              list.map((s) =>
                s.status ? (
                  <AttendanceStatusDot key={s.id} status={s.status} />
                ) : (
                  <span key={s.id} className="inline-flex size-6 items-center justify-center rounded-pill border border-dashed border-field-border">
                    <span className="sr-only">{s.state === "in_progress" ? "In class now" : s.state === "ended" ? "Class being checked" : "Upcoming class"}</span>
                  </span>
                ),
              )
            ) : (
              <span aria-hidden="true" className="inline-flex size-6 items-center justify-center">
                <span className="size-1 rounded-pill bg-field-border" />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

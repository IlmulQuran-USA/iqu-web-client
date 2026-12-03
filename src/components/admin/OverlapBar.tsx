import type { Interval, Presence } from "@/data";
import { timeWithZone } from "@/components/portal/format";

/*
 * OverlapBar (spec §6.3, §7C): the teacher's time in the Zoom meeting, the student's, and the band where they
 * were together, on one timeline from the scheduled start. Admin only (owner answers 6 and 8: families and
 * teachers see the status, never the minutes). Read only: these are measured facts. The sentence under it
 * says the same thing in words, so the bar is never the only way to read it.
 */

const MIN = 60_000;

export function OverlapBar({ startsAt, minutes, presence, now, zone }: { startsAt: string; minutes: number; presence: Presence; now: Date; zone: string }) {
  const start = Date.parse(startsAt);
  const end = (i: Interval) => (i.to ? Date.parse(i.to) : now.getTime());
  const sides = [presence.teacher, presence.student].filter((i): i is Interval => !!i);
  const from = Math.min(start, ...sides.map((i) => Date.parse(i.from)));
  const to = Math.max(start + minutes * MIN, ...sides.map(end));
  const span = Math.max(1, to - from);
  const at = (ms: number) => `${(((ms - from) / span) * 100).toFixed(2)}%`;
  const width = (a: number, b: number) => `${(((Math.max(a, b) - a) / span) * 100).toFixed(2)}%`;
  const together =
    presence.teacher && presence.student
      ? ([Math.max(Date.parse(presence.teacher.from), Date.parse(presence.student.from)), Math.min(end(presence.teacher), end(presence.student))] as const)
      : null;
  const togetherMin = together && together[1] > together[0] ? Math.round((together[1] - together[0]) / MIN) : 0;
  const words = (who: string, i: Interval | null) =>
    i ? `${who} ${timeWithZone(new Date(i.from), zone)} to ${i.to ? timeWithZone(new Date(i.to), zone) : "now"}` : `${who} did not join`;

  const rows: { label: string; i: Interval | null; tone: string }[] = [
    { label: "Teacher", i: presence.teacher, tone: "bg-primary" },
    { label: "Student", i: presence.student, tone: "bg-link" },
  ];
  return (
    <figure className="mb-2">
      <div aria-hidden="true" className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
            <span className="text-ui-xs text-ink-muted">{r.label}</span>
            <span className="relative h-2.5 rounded-chip bg-surface-2">
              {r.i ? <span className={`absolute inset-y-0 rounded-chip ${r.tone}`} style={{ left: at(Date.parse(r.i.from)), width: width(Date.parse(r.i.from), end(r.i)) }} /> : null}
            </span>
          </div>
        ))}
        <div className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
          <span className="text-ui-xs text-ink-muted">Together</span>
          <span className="relative h-2.5 rounded-chip bg-surface-2">
            {together && togetherMin > 0 ? <span className="absolute inset-y-0 rounded-chip bg-accent-strong" style={{ left: at(together[0]), width: width(together[0], together[1]) }} /> : null}
          </span>
        </div>
      </div>
      <figcaption className="mt-2 text-ui-xs text-ink-muted">
        {words("Teacher", presence.teacher)} · {words("student", presence.student)} · together {togetherMin} min.
      </figcaption>
    </figure>
  );
}

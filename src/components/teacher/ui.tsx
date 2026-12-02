import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AttendanceStatusBadge } from "@/components/portal/AttendanceStatusBadge";
import { dateIn, timeWithZone } from "@/components/portal/format";
import { ClassClock } from "@/components/teacher/Clock";
import { courseById } from "@/content/pricing";
import { JoinClassButton } from "@/components/family/JoinClassButton";
import { joinOpensAt, type JoinState } from "@/lib/family/join";
import {
  DHAKA,
  dualTime,
  studentSides,
  type ScheduleRow,
} from "@/lib/teacher/schedule";

/*
 * The teacher portal's pieces (portal Batch 5). Teachers have limited
 * English (owner answer 6): short labels, short sentences, no jargon. Every
 * time is shown in Dhaka first, with the student's own time beside it
 * (DualClock, spec §7D.5).
 */

export const courseLabel = (courseId: ScheduleRow["courseId"]) =>
  courseId ? courseById(courseId).label : "Weekend Ilm Program";

/** Who the class is with: a student, or a group with its students. */
export function rowTitle(row: ScheduleRow): string {
  if (row.group)
    return `${row.group} · ${row.students.length} ${row.students.length === 1 ? "student" : "students"}`;
  const s = row.students[0];
  return `${s.firstName} ${s.lastName}`;
}

/** Dhaka time (strong), then the student's time. A group shares one zone in the mock; a mixed group shows each zone once. */
export function DualTimeText({
  row,
  compact = false,
}: {
  row: ScheduleRow;
  compact?: boolean;
}) {
  const at = new Date(row.startsAt);
  const sides = [
    studentSides(
      at,
      row.students.map((s) => s.zone),
    ),
  ];
  const label = row.group ? "Students" : "Student";
  return (
    <span
      className={compact ? "flex flex-wrap gap-x-2 text-ui" : "block text-ui"}
    >
      <span className="font-medium text-ink tabular-nums">
        {dualTime(at, DHAKA).dhaka}
      </span>
      <span className="text-ink-body tabular-nums">
        {compact ? null : <br />}
        {compact ? "· " : null}
        {label}: {sides.join(", ")}
      </span>
    </span>
  );
}

/** What the class is doing now, in plain words: starts soon / in class now (with minutes so far) / its status from Zoom. */
export function RowState({ row, nowMs }: { row: ScheduleRow; nowMs: number }) {
  if (row.state === "ended") {
    const statuses = row.classes.map((c) => c.status);
    if (!row.group && statuses[0])
      return <AttendanceStatusBadge status={statuses[0]} />;
    if (row.group && statuses.some(Boolean)) {
      const present = statuses.filter(
        (s) => s === "present" || s === "partial" || s === "technical-issue",
      ).length;
      return (
        <span className="text-ui text-ink-body tabular-nums">
          Ended · {present} of {row.students.length} joined
        </span>
      );
    }
    return (
      <span className="text-ui text-ink-muted">
        Ended · status not ready yet
      </span>
    );
  }
  // Before and during the class the words follow the clock (a client tick, like the Join button).
  return (
    <ClassClock
      startsAt={row.startsAt}
      minutes={row.minutes}
      serverNow={nowMs}
    />
  );
}

/** The Join button for a row (the teacher's next class only: one filled button per view). */
export function RowJoin({
  row,
  nowMs,
  forced,
}: {
  row: ScheduleRow;
  nowMs: number;
  forced: JoinState | null;
}) {
  return (
    <JoinClassButton
      sessionId={row.sessionId}
      startsAt={row.startsAt}
      minutes={row.minutes}
      opensText={timeWithZone(joinOpensAt(row.startsAt), DHAKA)}
      serverNow={nowMs}
      forced={forced}
      setupNote="Join does not work in this preview yet. Nothing was opened."
      ended={<RowState row={{ ...row, state: "ended" }} nowMs={nowMs} />}
    />
  );
}

/** Student names as links to their page. */
export function StudentLinks({ row }: { row: ScheduleRow }) {
  return (
    <ul className="flex flex-wrap gap-x-3">
      {row.students.map((s) => (
        <li key={s.id}>
          <Link
            href={`/t/students/${s.id}`}
            className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2"
          >
            {s.firstName} {s.lastName}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The DST warning (spec §7D.5): two weeks before a North American clock change. Dhaka has no clock change, so
 * in March (clocks go forward) a class moves one hour earlier in Dhaka, and in November one hour later.
 */
export function DstBanner({ change }: { change: Date | null }) {
  if (!change) return null;
  return (
    <div
      role="note"
      className="flex gap-3 rounded-card bg-warning-tint p-4 text-ui"
    >
      <TriangleAlert
        aria-hidden="true"
        strokeWidth={1.5}
        className="mt-0.5 size-5 shrink-0 text-warning"
      />
      <p className="text-ink">
        <span className="font-medium">
          US and Canada clocks change on {dateIn(change, "America/New_York")}.
        </span>{" "}
        From that day, class times in Dhaka move one hour{" "}
        {change.getUTCMonth() < 6 ? "earlier" : "later"}.
      </p>
    </div>
  );
}

/** A labelled fact for the teacher (plain dt/dd). */
export function TFact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-ui text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-body break-words text-ink">{children}</dd>
    </div>
  );
}

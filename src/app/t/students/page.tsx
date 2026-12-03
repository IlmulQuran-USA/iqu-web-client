import Link from "next/link";
import { Empty, PageHead, Section } from "@/components/family/ui";
import { zoneLabelIn } from "@/components/portal/format";
import {
  teacherContext,
  teacherMeta,
  TeacherShell,
} from "@/components/teacher/context";
import { courseLabel, TFact } from "@/components/teacher/ui";
import type { TeacherClass, TeacherStudent } from "@/data/contracts";
import type { ProgressTrack } from "@/data/contracts/progress";
import { attendanceShare } from "@/lib/teacher/roster";
import { weeklyPattern, type WeeklySlot } from "@/lib/teacher/schedule";

/*
 * /t/students: the students this teacher teaches, and nobody else (spec
 * §7D.5 Classes + Roster, as reduced by owner answer 6). For each: course,
 * level, class length, days a week and the weekly class times (Dhaka, with
 * the student's own time beside it), attendance over the last four weeks
 * and what the student is on now (W-TCH-04.1; parity audit, 3 Dec 2026;
 * progress is sample data until its source is decided). No fees, billing, help with fees,
 * family or contact details: the teacher's slice has none
 * (src/data/contracts/teaching.ts). A Weekend group is shown as one class
 * with its students.
 */

export const instant = false;

export const metadata = teacherMeta(
  "Students",
  "/t/students",
  "The students you teach, with their course, level and class times.",
);

export default async function TeacherStudentsPage() {
  const ctx = await teacherContext("/t/students");
  const now = new Date();
  // The last four weeks (attendance) and the next two (class times).
  const view = await ctx.data.teaching.view(
    ctx.teacherId,
    new Date(now.getTime() - 28 * 86_400_000),
    new Date(now.getTime() + 14 * 86_400_000),
  );
  if (!view) return null;
  const monthly = view.students.filter((s) => s.program === "monthly");
  const groups = new Map<string, TeacherStudent[]>();
  for (const s of view.students)
    if (s.group) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  const nowIso = now.toISOString();
  const classesOf = (id: string) =>
    view.classes.filter((c) => c.studentId === id);
  const comingOf = (id: string) =>
    classesOf(id).filter((c) => c.startsAt >= nowIso);
  const progress = new Map(
    await Promise.all(
      monthly.map(
        async (s) =>
          [s.id, await ctx.data.progress.forStudent(s.id)] as const,
      ),
    ),
  );

  return (
    <TeacherShell ctx={ctx} title="Students" current="/t/students">
      <div className="space-y-8">
        <PageHead
          title="My students"
          lead={
            <p>
              {monthly.length} {monthly.length === 1 ? "student" : "students"}{" "}
              in monthly courses
              {groups.size ? `, and ${[...groups.keys()].join(", ")}` : ""}.
              Class times are in Dhaka. The student’s own time is beside it.
            </p>
          }
        />

        {view.students.length === 0 ? (
          <Empty>You have no students yet. The admin team will add them.</Empty>
        ) : null}

        {monthly.length ? (
          <section aria-labelledby="monthly-title" className="space-y-4">
            <h2
              id="monthly-title"
              className="font-display text-heading-lg font-medium text-ink"
            >
              Monthly courses
            </h2>
            <ul className="grid gap-4 lg:grid-cols-2">
              {monthly.map((s) => (
                <li
                  key={s.id}
                  className="rounded-card border border-rule bg-paper p-5"
                >
                  <StudentCard
                    s={s}
                    slots={weeklyPattern(comingOf(s.id), s.zone)}
                    attendance={attendanceShare(classesOf(s.id))}
                    nowOn={progress.get(s.id)?.tracks[0] ?? null}
                    at={now}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {[...groups.entries()].map(([name, members]) => (
          <Section
            key={name}
            title={name}
            id={`group-${name.replace(/\W+/g, "-").toLowerCase()}`}
          >
            <GroupCard
              members={members}
              classes={view.classes.filter(
                (c) =>
                  c.startsAt >= nowIso &&
                  members.some((m) => m.id === c.studentId),
              )}
              at={now}
            />
          </Section>
        ))}
      </div>
    </TeacherShell>
  );
}

function Slots({
  slots,
  group = false,
}: {
  slots: WeeklySlot[];
  group?: boolean;
}) {
  if (!slots.length)
    return (
      <p className="text-ui text-ink-muted">
        No classes in the next two weeks.
      </p>
    );
  return (
    <ul className="space-y-1">
      {slots.map((t) => (
        <li
          key={`${t.dhakaDay}-${t.dhakaTime}`}
          className="text-ui tabular-nums"
        >
          <span className="font-medium text-ink">
            {t.dhakaDay} {t.dhakaTime} Dhaka
          </span>
          <span className="text-ink-body">
            {" "}
            · {group ? "Students" : "Student"}: {t.student}
          </span>
        </li>
      ))}
    </ul>
  );
}

function StudentCard({
  s,
  slots,
  attendance,
  nowOn,
  at,
}: {
  s: TeacherStudent;
  slots: WeeklySlot[];
  attendance: ReturnType<typeof attendanceShare>;
  nowOn: ProgressTrack | null;
  at: Date;
}) {
  return (
    <article aria-labelledby={`st-${s.id}`} className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 id={`st-${s.id}`} className="text-body-lg font-medium text-ink">
          <Link
            href={`/t/students/${s.id}`}
            className="inline-flex min-h-11 items-center text-link underline underline-offset-2"
          >
            {s.firstName} {s.lastName}
          </Link>
        </h3>
        <span className="text-ui text-ink-muted">
          {s.adult ? "Adult" : `Age ${s.age}`}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <TFact label="Course">{courseLabel(s.courseId)}</TFact>
        <TFact label="Level">{s.level ?? "Not given"}</TFact>
        <TFact label="Class length">{s.minutes} min</TFact>
        <TFact label="Days">{s.daysPerWeek} a week</TFact>
        <TFact label="Student’s time zone">{zoneLabelIn(s.zone, at)}</TFact>
        {/* W-TCH-04.1 (parity audit, 3 Dec 2026): attendance and where the student is now. */}
        <TFact label="Attendance, last 4 weeks">
          {attendance.percent === null ? (
            <span className="text-ink-muted">No classes held yet</span>
          ) : (
            <span className="tabular-nums">
              {attendance.percent}%{" "}
              <span className="text-ui text-ink-muted">
                ({attendance.attended} of {attendance.held})
              </span>
            </span>
          )}
        </TFact>
        <TFact label={nowOn ? `Now on: ${nowOn.label}` : "Now on"}>
          {nowOn ? nowOn.current : <span className="text-ink-muted">No progress yet</span>}
        </TFact>
      </dl>
      <div>
        <h4 className="text-ui font-medium text-ink-muted">Class times</h4>
        <div className="mt-1">
          <Slots slots={slots} />
        </div>
      </div>
    </article>
  );
}

function GroupCard({
  members,
  classes,
  at,
}: {
  members: TeacherStudent[];
  classes: TeacherClass[];
  at: Date;
}) {
  const first = members[0];
  const slots = weeklyPattern(
    classes.filter((c) => c.studentId === first.id),
    members.map((m) => m.zone),
  );
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <TFact label="Course">{courseLabel(first.courseId)}</TFact>
        <TFact label="Class length">{first.minutes} min</TFact>
        <TFact label="Days">{first.daysPerWeek} a week</TFact>
        <TFact label="Students’ time zone">
          {[...new Set(members.map((m) => zoneLabelIn(m.zone, at)))].join(", ")}
        </TFact>
      </dl>
      <div>
        <h3 className="text-ui font-medium text-ink-muted">Class times</h3>
        <div className="mt-1">
          <Slots slots={slots} group />
        </div>
      </div>
      <div>
        <h3 className="text-ui font-medium text-ink-muted">Students</h3>
        <ul className="mt-1 flex flex-wrap gap-x-4">
          {members.map((m) => (
            <li key={m.id}>
              <Link
                href={`/t/students/${m.id}`}
                className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2"
              >
                {m.firstName} {m.lastName}
              </Link>
              <span className="text-ui text-ink-muted">
                {" "}
                · {m.adult ? "Adult" : `Age ${m.age}`}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

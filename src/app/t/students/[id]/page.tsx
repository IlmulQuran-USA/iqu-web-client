import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JuzGrid, Remarks, Tracks } from "@/components/family/learning";
import { Empty, MoreLink, PreviewNote, Section } from "@/components/family/ui";
import { shortDayIn, ymdText, zoneLabelIn } from "@/components/portal/format";
import {
  teacherContext,
  teacherMeta,
  TeacherShell,
} from "@/components/teacher/context";
import {
  courseLabel,
  DualTimeText,
  RowJoin,
  RowState,
  TFact,
} from "@/components/teacher/ui";
import { previewJoinState } from "@/lib/family/join";
import {
  DHAKA,
  nextRow,
  scheduleRows,
  weeklyPattern,
} from "@/lib/teacher/schedule";

/*
 * /t/students/[id]: one of the teacher's own students (spec §7D.5 Roster's
 * student drawer, as its own page; owner answer 6: schedule, students and
 * progress only). Course, level, class length, days, the weekly class times
 * (Dhaka, with the student's time beside it), the next classes with Join on
 * the teacher's next class, recent classes with their status from Zoom (never
 * the minutes), and progress, read only (SOURCE PENDING: the progress
 * contract). A student who is not this teacher's is a 404: the proxy asks
 * src/lib/auth/exists.ts first, and this page checks again.
 */

export const instant = false;

export async function generateMetadata({
  params,
}: PageProps<"/t/students/[id]">): Promise<Metadata> {
  const { id } = await params;
  return teacherMeta("Student", `/t/students/${id}`);
}

export default async function TeacherStudentPage({
  params,
  searchParams,
}: PageProps<"/t/students/[id]">) {
  const { id } = await params;
  const ctx = await teacherContext(`/t/students/${id}`);
  const student = await ctx.data.teaching.student(ctx.teacherId, id);
  if (!student) notFound();
  const now = new Date();
  const nowMs = now.getTime();
  const [view, soon, progress] = await Promise.all([
    ctx.data.teaching.view(
      ctx.teacherId,
      new Date(nowMs - 28 * 86_400_000),
      new Date(nowMs + 14 * 86_400_000),
    ),
    ctx.data.teaching.view(
      ctx.teacherId,
      new Date(nowMs - 2 * 86_400_000),
      new Date(nowMs + 8 * 86_400_000),
    ),
    ctx.data.progress.forStudent(student.id),
  ]);
  const own = (view?.classes ?? []).filter((c) => c.studentId === student.id);
  const rows = scheduleRows(own, [student]);
  const upcoming = rows
    .filter(
      (r) => new Date(r.startsAt).getTime() + (r.minutes + 30) * 60_000 > nowMs,
    )
    .slice(0, 5);
  const recent = rows
    .filter((r) => r.state === "ended" && !upcoming.includes(r))
    .slice(-8)
    .reverse();
  // Join only on the teacher's next class overall (one filled button per view), when it is with this student.
  const next = soon
    ? nextRow(scheduleRows(soon.classes, soon.students), nowMs)
    : null;
  const forced = previewJoinState((await searchParams).join, ctx.preview);
  const slots = weeklyPattern(
    own.filter((c) => c.startsAt >= now.toISOString()),
    student.zone,
  );
  const hifz = student.courseId === "quran-hifz" && progress?.juzDone;
  const currentJuz = hifz
    ? Number(/Juz (\d+)/.exec(progress.tracks[0]?.current ?? "")?.[1] ?? 0) ||
      null
    : null;
  const name = `${student.firstName} ${student.lastName}`;

  return (
    <TeacherShell ctx={ctx} title={student.firstName} current="/t/students">
      <div className="space-y-8">
        <MoreLink href="/t/students">All students</MoreLink>
        <header>
          <h1 className="font-display text-heading-xl font-medium text-balance text-ink md:text-display-md">
            {name}
          </h1>
          <p className="mt-1 text-body text-ink-body">
            {student.adult ? "Adult" : `Age ${student.age}`}
            {student.group ? ` · ${student.group}` : ""}
          </p>
        </header>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
          <TFact label="Course">{courseLabel(student.courseId)}</TFact>
          <TFact label="Level">{student.level ?? "Not given"}</TFact>
          <TFact label="Class length">{student.minutes} min</TFact>
          <TFact label="Days">{student.daysPerWeek} a week</TFact>
          <TFact label="Student’s time zone">
            {zoneLabelIn(student.zone, now)}
          </TFact>
        </dl>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-7">
            <Section title="Class times" id="times">
              {slots.length ? (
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
                        · Student: {t.student}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ui text-ink-muted">
                  No classes in the next two weeks.
                </p>
              )}
            </Section>

            <Section title="Next classes" id="next">
              {upcoming.length ? (
                <ul className="divide-y divide-rule">
                  {upcoming.map((row) => (
                    <li
                      key={row.key}
                      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="text-ui font-medium text-ink">
                          {shortDayIn(new Date(row.startsAt), DHAKA)} ·{" "}
                          {row.minutes} min
                          {row.kind === "makeup" ? " · make-up class" : ""}
                        </p>
                        <DualTimeText row={row} compact />
                      </div>
                      <div className="shrink-0">
                        {row.key === next?.key ? (
                          <RowJoin row={row} nowMs={nowMs} forced={forced} />
                        ) : (
                          <RowState row={row} nowMs={nowMs} />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No classes in the next two weeks.</Empty>
              )}
            </Section>

            <Section title="Past classes" id="recent">
              {recent.length ? (
                <ul className="divide-y divide-rule">
                  {recent.map((row) => (
                    <li
                      key={row.key}
                      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="text-ui font-medium text-ink">
                          {shortDayIn(new Date(row.startsAt), DHAKA)} ·{" "}
                          {row.minutes} min
                          {row.kind === "makeup" ? " · make-up class" : ""}
                        </p>
                        <DualTimeText row={row} compact />
                      </div>
                      <RowState row={row} nowMs={nowMs} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No classes yet.</Empty>
              )}
              <p className="mt-4 text-ui text-ink-body">
                The status comes from Zoom. Post your class updates in Telegram,
                as before.
              </p>
            </Section>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Section title="Progress" id="progress">
              {progress && (progress.tracks.length || hifz) ? (
                <div className="space-y-5">
                  {ctx.preview ? (
                    <PreviewNote plain>
                      Preview: sample progress. Where progress will come from is
                      still being decided.
                    </PreviewNote>
                  ) : null}
                  {hifz ? (
                    <JuzGrid
                      done={progress.juzDone ?? []}
                      current={currentJuz}
                    />
                  ) : null}
                  <Tracks tracks={progress.tracks} />
                </div>
              ) : (
                <Empty>
                  No progress yet. It shows here after the first classes.
                </Empty>
              )}
            </Section>
            <Section title="Notes from classes" id="notes">
              {progress?.remarks.length ? (
                <Remarks remarks={progress.remarks} zone={DHAKA} />
              ) : (
                <Empty>No notes yet.</Empty>
              )}
            </Section>
            {progress?.milestones.length ? (
              <Section title="Steps reached" id="milestones">
                <ol className="space-y-2">
                  {[...progress.milestones].reverse().map((m) => (
                    <li key={`${m.on}-${m.title}`} className="text-ui">
                      <span className="text-ink-muted tabular-nums">
                        {ymdText(m.on)}
                      </span>{" "}
                      · <span className="text-ink">{m.title}</span>
                    </li>
                  ))}
                </ol>
              </Section>
            ) : null}
          </div>
        </div>
      </div>
    </TeacherShell>
  );
}

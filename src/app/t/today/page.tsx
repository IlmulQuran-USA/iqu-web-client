import Link from "next/link";
import { ArchFrame } from "@/components/ui/ArchFrame";
import {
  Empty,
  JoinPreviewSwitch,
  MoreLink,
  PageHead,
  Section,
} from "@/components/family/ui";
import { dstChangeSoon } from "@/components/portal/days";
import { longDateIn } from "@/components/portal/format";
import { DhakaNow } from "@/components/teacher/Clock";
import {
  teacherContext,
  teacherMeta,
  TeacherShell,
} from "@/components/teacher/context";
import {
  courseLabel,
  DstBanner,
  DualTimeText,
  RowJoin,
  RowState,
  rowTitle,
  StudentLinks,
} from "@/components/teacher/ui";
import { previewJoinState } from "@/lib/family/join";
import {
  DHAKA,
  dhakaDay,
  nextRow,
  scheduleRows,
  todayInDhaka,
} from "@/lib/teacher/schedule";

/*
 * /t/today: the teacher's landing screen (spec §7D.5 "Today"; plan §4.4,
 * reduced by owner answer 6). Teachers keep posting class updates in
 * Telegram with /classformat, and Telegram + Google Sheets stay the record
 * of attendance and salary, so this page has no class record, no attendance
 * entry and no reminders of its own. One card per class today (a Weekend
 * group is one class): who, course, Dhaka time with the student's own time
 * beside it, length, and Join on the next class only. Short, plain words.
 */

export const instant = false;

export const metadata = teacherMeta(
  "Today",
  "/t/today",
  "Today’s classes, in Dhaka time with each student’s time beside it.",
);

export default async function TeacherTodayPage({
  searchParams,
}: PageProps<"/t/today">) {
  const ctx = await teacherContext("/t/today");
  const now = new Date();
  const today = dhakaDay(todayInDhaka(now));
  const view = await ctx.data.teaching.view(
    ctx.teacherId,
    today.from,
    today.to,
  );
  if (!view) return null;
  const rows = scheduleRows(view.classes, view.students);
  // The teacher's next class, today or later (spec: "No classes today. Next: …"). Join is on it, wherever it is.
  const soon = await ctx.data.teaching.view(
    ctx.teacherId,
    new Date(now.getTime() - 2 * 86_400_000),
    new Date(now.getTime() + 8 * 86_400_000),
  );
  const next = soon
    ? nextRow(scheduleRows(soon.classes, soon.students), now.getTime())
    : null;
  const nextIsToday = !!next && rows.some((r) => r.key === next.key);
  const forced = previewJoinState((await searchParams).join, ctx.preview);
  const done = rows.filter((r) => r.state === "ended").length;
  const live = rows.filter((r) => r.state === "in_progress").length;
  const firstName = view.teacher.name
    .replace(/^(Hafez|Hafezah|Mawlana|Mufti|Ustadh|Ustadha)\s+/, "")
    .split(" ")[0];

  return (
    <TeacherShell ctx={ctx} title="Today" current="/t/today">
      <div className="space-y-8">
        <PageHead
          title={`As-salamu alaykum, ${firstName}`}
          lead={
            <p className="tabular-nums">
              {longDateIn(now, DHAKA)} · Now{" "}
              <DhakaNow serverNow={now.getTime()} /> Dhaka
            </p>
          }
        />

        <DstBanner change={dstChangeSoon(now)} />

        {next && !nextIsToday ? (
          <Section title="Next class" id="next">
            <div className="space-y-3">
              <p className="text-body text-ink">
                {next.group ? (
                  <span className="font-medium">{rowTitle(next)}</span>
                ) : (
                  <Link
                    href={`/t/students/${next.students[0].id}`}
                    className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-2"
                  >
                    {rowTitle(next)}
                  </Link>
                )}
                <span className="text-ink-body">
                  {" "}
                  · {courseLabel(next.courseId)} · {next.minutes} min
                </span>
              </p>
              <p className="text-ui font-medium text-ink">
                {longDateIn(new Date(next.startsAt), DHAKA)}
              </p>
              <DualTimeText row={next} />
              <RowJoin row={next} nowMs={now.getTime()} forced={forced} />
            </div>
          </Section>
        ) : null}

        <section aria-labelledby="classes-title" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2
              id="classes-title"
              className="font-display text-heading-lg font-medium text-ink"
            >
              Today’s classes
            </h2>
            <p className="text-ui text-ink-muted tabular-nums">
              {[
                `${rows.length} ${rows.length === 1 ? "class" : "classes"}`,
                done ? `${done} ended` : null,
                live ? `${live} in class now` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          {rows.length === 0 ? (
            <Empty
              action={<MoreLink href="/t/schedule">See your week</MoreLink>}
            >
              No classes today.
            </Empty>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {rows.map((row) => (
                <li
                  key={row.key}
                  className="flex flex-col gap-4 rounded-card border border-rule bg-paper p-5"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-12 shrink-0">
                      <ArchFrame
                        name={
                          row.group ??
                          `${row.students[0].firstName} ${row.students[0].lastName}`
                        }
                        decorative
                        ratio="portrait"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-body font-medium text-ink">
                        {row.group ? (
                          rowTitle(row)
                        ) : (
                          <Link
                            href={`/t/students/${row.students[0].id}`}
                            className="inline-flex min-h-11 items-center text-link underline underline-offset-2"
                          >
                            {rowTitle(row)}
                          </Link>
                        )}
                      </h3>
                      <p className="text-ui text-ink-body">
                        {courseLabel(row.courseId)} · {row.minutes} min
                        {row.kind === "makeup" ? " · make-up class" : ""}
                      </p>
                    </div>
                  </div>
                  <DualTimeText row={row} />
                  {row.group ? <StudentLinks row={row} /> : null}
                  <div className="mt-auto">
                    {row.key === next?.key ? (
                      <RowJoin
                        row={row}
                        nowMs={now.getTime()}
                        forced={forced}
                      />
                    ) : (
                      <RowState row={row} nowMs={now.getTime()} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {ctx.preview && next ? (
          <JoinPreviewSwitch path="/t/today" current={forced} who="Teachers" />
        ) : null}

        <p className="max-w-measure text-ui text-ink-body">
          Post your class updates in Telegram with /classformat, as before. This
          page does not save attendance.
        </p>
      </div>
    </TeacherShell>
  );
}

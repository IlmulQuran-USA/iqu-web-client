import Link from "next/link";
import { JoinPreviewSwitch, PageHead } from "@/components/family/ui";
import { dstChangeSoon } from "@/components/portal/days";
import { ymdText } from "@/components/portal/format";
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
} from "@/components/teacher/ui";
import { cn } from "@/lib/cn";
import { previewJoinState } from "@/lib/family/join";
import {
  dhakaWeek,
  nextRow,
  scheduleRows,
  todayInDhaka,
} from "@/lib/teacher/schedule";

/*
 * /t/schedule: the teacher's week (spec §7D.5 Classes, as reduced by owner
 * answer 6: schedule only). Monday to Sunday in Dhaka, each day's classes in
 * order, Dhaka time first with each student's own time beside it (the
 * student's day too when it is not Dhaka's day). The week is in the URL
 * (?week=YYYY-MM-DD). Join shows on the teacher's next class only, when it
 * falls in the week on screen.
 */

export const instant = false;

export const metadata = teacherMeta(
  "Week",
  "/t/schedule",
  "Your classes this week, in Dhaka time with each student’s time beside it.",
);

const weekday = (ymd: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(
    new Date(`${ymd}T12:00:00Z`),
  );

export default async function TeacherWeekPage({
  searchParams,
}: PageProps<"/t/schedule">) {
  const ctx = await teacherContext("/t/schedule");
  const sp = await searchParams;
  const now = new Date();
  const week = dhakaWeek(sp.week, now);
  const view = await ctx.data.teaching.view(ctx.teacherId, week.from, week.to);
  if (!view) return null;
  const rows = scheduleRows(view.classes, view.students);
  // The next class overall (it may be in another week): Join only when it is on screen.
  const upcoming = await ctx.data.teaching.view(
    ctx.teacherId,
    new Date(now.getTime() - 2 * 86_400_000),
    new Date(now.getTime() + 8 * 86_400_000),
  );
  const next = upcoming
    ? nextRow(scheduleRows(upcoming.classes, upcoming.students), now.getTime())
    : null;
  const forced = previewJoinState(sp.join, ctx.preview);
  const today = todayInDhaka(now);
  const here = (ymd: string) => `/t/schedule?week=${ymd}`;
  const onScreen = next && rows.some((r) => r.key === next.key);

  return (
    <TeacherShell ctx={ctx} title="Week" current="/t/schedule">
      <div className="space-y-8">
        <PageHead
          title={
            week.isThisWeek ? "This week" : `Week of ${ymdText(week.monday)}`
          }
          lead={<p>Times in Dhaka. The student’s own time is beside it.</p>}
          actions={
            <nav aria-label="Weeks" className="flex flex-wrap gap-2">
              <WeekLink href={here(week.prev)}>Last week</WeekLink>
              {week.isThisWeek ? null : (
                <WeekLink href="/t/schedule">This week</WeekLink>
              )}
              <WeekLink href={here(week.next)}>Next week</WeekLink>
            </nav>
          }
        />
        <DstBanner change={dstChangeSoon(now)} />
        <p className="text-ui text-ink-muted tabular-nums">
          {ymdText(week.days[0].ymd)} to {ymdText(week.days[6].ymd)} ·{" "}
          {rows.length} {rows.length === 1 ? "class" : "classes"}
        </p>
        <ol className="space-y-6">
          {week.days.map((day) => {
            const list = rows.filter(
              (r) =>
                r.startsAt >= day.from.toISOString() &&
                r.startsAt < day.to.toISOString(),
            );
            const isToday = day.ymd === today;
            return (
              <li
                key={day.ymd}
                aria-current={isToday ? "date" : undefined}
                className={cn(
                  "rounded-card p-5 sm:p-6",
                  isToday
                    ? "border-2 border-ink bg-paper"
                    : "border border-rule bg-paper",
                )}
              >
                <h2
                  id={`d-${day.ymd}`}
                  className="font-display text-heading-md font-medium text-ink"
                >
                  {weekday(day.ymd)}, {ymdText(day.ymd)}
                  {isToday ? (
                    <span className="ml-2 align-middle text-ui font-medium text-ink-body">
                      (today)
                    </span>
                  ) : null}
                </h2>
                {list.length === 0 ? (
                  <p className="mt-2 text-ui text-ink-muted">No classes.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-rule">
                    {list.map((row) => (
                      <li
                        key={row.key}
                        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1 basis-64">
                          <p className="text-body text-ink">
                            {row.group ? (
                              <span className="font-medium">
                                {rowTitle(row)}
                              </span>
                            ) : (
                              <Link
                                href={`/t/students/${row.students[0].id}`}
                                className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-2"
                              >
                                {rowTitle(row)}
                              </Link>
                            )}
                          </p>
                          <p className="text-ui text-ink-body">
                            {courseLabel(row.courseId)} · {row.minutes} min
                            {row.kind === "makeup" ? " · make-up class" : ""}
                          </p>
                          <DualTimeText row={row} compact />
                        </div>
                        <div className="shrink-0">
                          {onScreen && row.key === next?.key ? (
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
              </li>
            );
          })}
        </ol>
        {ctx.preview && onScreen ? (
          <JoinPreviewSwitch
            path="/t/schedule"
            current={forced}
            who="Teachers"
          />
        ) : null}{" "}
      </div>
    </TeacherShell>
  );
}

function WeekLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center rounded-pill border border-rule px-4 text-ui font-medium text-ink hov:border-ink"
    >
      {children}
    </Link>
  );
}

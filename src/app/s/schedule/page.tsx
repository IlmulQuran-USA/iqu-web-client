import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { courseById } from "@/content/pricing";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { JoinClassButton } from "@/components/family/JoinClassButton";
import { MonthCalendar, StatusLegend } from "@/components/family/learning";
import { ClassRow, Empty, JoinPreviewSwitch, MoreLink, PageHead, Section } from "@/components/family/ui";
import { dateIn, timeWithZone, zoneLabelIn } from "@/components/portal/format";
import { Button, ButtonLink } from "@/components/ui/Button";
import { monthLong } from "@/lib/family/billing";
import { cn } from "@/lib/cn";
import { joinOpensAt, previewJoinState } from "@/lib/family/join";
import { nextClass } from "@/lib/family/learner";
import { monthStats, weekOf, ymdIn } from "@/lib/family/view";

/*
 * /s/schedule (spec §7D.3; plan §4.2): her classes, week or month, every
 * time in her own zone (named in the header). The week view pages week by
 * week, Monday to Sunday (W-STU-02.2; parity audit, 3 Dec 2026): each class
 * with its length, make-up classes marked, Join on the next one when its
 * window opens, and on a class that has ended its status and "Report a
 * problem" (never the Zoom minutes, owner answer 8). The month view is the
 * calendar of the six statuses. The view, the week and the month live in the URL.
 * "Request a reschedule" goes to our team as a message.
 */

export const instant = false;
export const metadata = learnerMeta("Schedule", "/s/schedule", "Your classes, week and month, in your time zone.");

const shift = (ym: string, by: number) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

export default async function SchedulePage({ searchParams }: PageProps<"/s/schedule">) {
  const ctx = await learnerContext("/s/schedule");
  const { view, zone, learner } = ctx;
  const sp = await searchParams;
  const now = new Date(view.now);
  const today = ymdIn(zone, now);
  const zoneName = zoneLabelIn(zone, now);
  const monthView = sp.view === "month";
  const forced = previewJoinState(sp.join, ctx.preview);
  const next = nextClass(view.sessions, now.getTime());
  const week = weekOf(sp.week, zone, now, view.sessions);
  const weekClasses = [...week.inWeek].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const nextOnScreen = !!next && weekClasses.some((s) => s.id === next.id);
  const ymdText = (ymd: string) => dateIn(new Date(`${ymd}T12:00:00Z`), "UTC");
  const course = learner.student.courseId ? courseById(learner.student.courseId).label : "Weekend Ilm Program";

  const months = [...new Set(view.sessions.map((s) => ymdIn(zone, new Date(s.startsAt)).slice(0, 7)))].sort();
  const asked = String(sp.month ?? "");
  const month = months.includes(asked) ? asked : today.slice(0, 7);
  const prev = months.includes(shift(month, -1)) ? shift(month, -1) : null;
  const after = months.includes(shift(month, 1)) ? shift(month, 1) : null;
  const inMonth = view.sessions.filter((s) => ymdIn(zone, new Date(s.startsAt)).slice(0, 7) === month);
  const stats = monthStats(view.sessions, month, zone);
  const seen = [...new Set(inMonth.map((s) => s.status).filter(Boolean))] as NonNullable<(typeof inMonth)[number]["status"]>[];

  const tab = (key: "week" | "month", label: string) => {
    const active = (key === "month") === monthView;
    return (
      <Link
        href={key === "month" ? "/s/schedule?view=month" : "/s/schedule"}
        aria-current={active ? "page" : undefined}
        className={cn("inline-flex min-h-11 items-center rounded-pill border px-4 text-ui font-medium", active ? "border-ink bg-tint text-ink" : "border-rule text-ink-body hov:border-ink")}
      >
        {label}
      </Link>
    );
  };
  const pagerLink = (href: string | null, label: string, dir: "prev" | "next") => {
    const inner = (
      <>
        {dir === "prev" ? <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
        <span>{label}</span>
        {dir === "next" ? <ChevronRight aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
      </>
    );
    return href ? (
      <ButtonLink href={href} variant="ghost" className="gap-1">
        {inner}
      </ButtonLink>
    ) : (
      <Button variant="ghost" disabled className="gap-1">
        {inner}
      </Button>
    );
  };

  return (
    <FamilyShell ctx={ctx} title="Schedule" current="/s/schedule">
      <div className="space-y-6">
        <PageHead
          title="Schedule"
          lead={`${course}. Every time is in ${zoneName}, your time zone.`}
          actions={
            <ButtonLink href="/s/schedule/reschedule" variant="secondary">
              Request a reschedule
            </ButtonLink>
          }
        />

        <nav aria-label="Schedule view">
          <ul className="flex flex-wrap gap-2">
            <li>{tab("week", "Week")}</li>
            <li>{tab("month", "Month")}</li>
          </ul>
        </nav>

        {monthView ? (
          <Section
            title={monthLong(month)}
            id="month"
            actions={
              <span className="flex items-center gap-1">
                {pagerLink(prev && `/s/schedule?view=month&month=${prev}`, "Earlier", "prev")}
                {pagerLink(after && `/s/schedule?view=month&month=${after}`, "Later", "next")}
              </span>
            }
          >
            <p className="-mt-2 mb-3 text-ui text-ink-body tabular-nums">
              {stats.held ? `${stats.attended} of ${stats.held} classes attended.` : "No classes held yet this month."} A class your teacher missed, or one that was not held, is never counted against you.
            </p>
            <MonthCalendar month={month} sessions={inMonth} zone={zone} today={today} caption={`Your classes in ${monthLong(month)}`} />
            <div className="mt-4 space-y-2">
              <StatusLegend only={seen} />
              <p className="flex items-center gap-1.5 text-ui-sm text-ink-body">
                <span aria-hidden="true" className="inline-flex size-5 rounded-pill border border-dashed border-field-border" />
                Upcoming, or being checked
              </p>
            </div>
          </Section>
        ) : (
          <>
            <Section
              title={week.isThisWeek ? "This week" : `Week of ${ymdText(week.monday)}`}
              id="week"
              actions={
                <span className="flex items-center gap-1">
                  {pagerLink(week.prev && `/s/schedule?week=${week.prev}`, "Earlier", "prev")}
                  {pagerLink(week.next && `/s/schedule?week=${week.next}`, "Later", "next")}
                </span>
              }
            >
              <p className="-mt-2 mb-3 text-ui text-ink-body">
                {ymdText(week.monday)} to {ymdText(week.sunday)} · times in {zoneName}
                {week.isThisWeek ? null : (
                  <>
                    {" · "}
                    <Link href="/s/schedule" className="inline-flex min-h-11 items-center text-link underline decoration-1 underline-offset-2 hov:decoration-2">
                      Back to this week
                    </Link>
                  </>
                )}
              </p>
              {weekClasses.length ? (
                <ul className="-my-3 divide-y divide-rule">
                  {weekClasses.map((s) => (
                    <ClassRow
                      key={s.id}
                      s={s}
                      zone={zone}
                      action={
                        s.state === "ended" && s.id !== next?.id ? (
                          <MoreLink href={`/s/messages/new?class=${s.id}`}>
                            Report a problem<span className="sr-only"> with the class on {dateIn(new Date(s.startsAt), zone)}</span>
                          </MoreLink>
                        ) : s.id === next?.id ? (
                          <JoinClassButton
                            sessionId={s.id}
                            startsAt={s.startsAt}
                            minutes={s.minutes}
                            opensText={timeWithZone(joinOpensAt(s.startsAt), zone)}
                            serverNow={now.getTime()}
                            forced={forced}
                            ended={<MoreLink href={`/s/classroom/${s.id}`}>See the class</MoreLink>}
                          />
                        ) : (
                          <MoreLink href={`/s/classroom/${s.id}`}>
                            Details<span className="sr-only"> of the class on {dateIn(new Date(s.startsAt), zone)}</span>
                          </MoreLink>
                        )
                      }
                    />
                  ))}
                </ul>
              ) : week.isThisWeek ? (
                <Empty action={<MoreLink href="/s/messages/new?topic=course">Message our team</MoreLink>}>No class is scheduled this week. If that’s not right, please let us know.</Empty>
              ) : (
                <Empty>No classes this week.</Empty>
              )}
            </Section>
            {ctx.preview && nextOnScreen ? <JoinPreviewSwitch path="/s/schedule" current={forced} who="Students" /> : null}
          </>
        )}
      </div>
    </FamilyShell>
  );
}

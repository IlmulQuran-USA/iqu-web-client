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
import { monthStats, ymdIn } from "@/lib/family/view";

/*
 * /s/schedule (spec §7D.3; plan §4.2): her classes, week or month, every
 * time in her own zone (named in the header). Coming up: each class with
 * its length, make-up classes marked, and Join on the next one when its
 * window opens. Recent: each class with its status and length (never the
 * Zoom minutes, owner answer 8) and "Report a problem". The month view is
 * the calendar of the six statuses. The view and the month live in the URL.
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
  const upcoming = view.sessions.filter((s) => s.state !== "ended" || s.id === next?.id);
  const recent = view.sessions.filter((s) => s.state === "ended" && s.id !== next?.id).reverse();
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
  const monthLink = (target: string | null, label: string, dir: "prev" | "next") => {
    const inner = (
      <>
        {dir === "prev" ? <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
        <span>{label}</span>
        {dir === "next" ? <ChevronRight aria-hidden="true" strokeWidth={1.5} className="size-4" /> : null}
      </>
    );
    return target ? (
      <ButtonLink href={`/s/schedule?view=month&month=${target}`} variant="ghost" className="gap-1">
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
                {monthLink(prev, "Earlier", "prev")}
                {monthLink(after, "Later", "next")}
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
            <Section title="Coming up" id="upcoming" actions={<span className="text-ui text-ink-muted">Times in {zoneName}</span>}>
              {upcoming.length ? (
                <ul className="-my-3 divide-y divide-rule">
                  {upcoming.map((s) => (
                    <ClassRow
                      key={s.id}
                      s={s}
                      zone={zone}
                      action={
                        s.id === next?.id ? (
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
              ) : (
                <Empty action={<MoreLink href="/s/messages/new?topic=course">Message our team</MoreLink>}>No class is scheduled in the next two weeks. If that’s not right, please let us know.</Empty>
              )}
            </Section>
            {ctx.preview && next ? <JoinPreviewSwitch path="/s/schedule" current={forced} who="Students" /> : null}

            <Section title="Recent classes" id="recent">
              {recent.length ? (
                <ul className="-my-3 divide-y divide-rule">
                  {recent.map((s) => (
                    <ClassRow
                      key={s.id}
                      s={s}
                      zone={zone}
                      action={
                        <MoreLink href={`/s/messages/new?class=${s.id}`}>
                          Report a problem<span className="sr-only"> with the class on {dateIn(new Date(s.startsAt), zone)}</span>
                        </MoreLink>
                      }
                    />
                  ))}
                </ul>
              ) : (
                <Empty>Your first class shows here after it ends.</Empty>
              )}
            </Section>
          </>
        )}
      </div>
    </FamilyShell>
  );
}

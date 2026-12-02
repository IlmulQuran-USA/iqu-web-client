import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { courseById } from "@/content/pricing";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { HomeworkList, JuzGrid, Remarks, StatusLegend, Tracks } from "@/components/family/learning";
import { JoinClassButton } from "@/components/family/JoinClassButton";
import { ChildSwitcher, ClassRow, Empty, Fact, JoinPreviewSwitch, MoreLink, PreviewNote, Section } from "@/components/family/ui";
import { dateIn, timeWithZone, zoneLabelIn } from "@/components/portal/format";
import { ArchFrame } from "@/components/ui/ArchFrame";
import { monthLong } from "@/lib/family/billing";
import { joinOpensAt, previewJoinState } from "@/lib/family/join";
import { nextClass } from "@/lib/family/learner";
import { childOf, monthStats, ymdIn } from "@/lib/family/view";

/*
 * /p/children/[id]: one child, read only (spec §7D.4; plan §4.3). The id is
 * looked up only among the signed-in family's own children; anything else is
 * a 404, so one family can never open another's child. Course, teacher (a
 * monogram arch: no stock photo, no invented portrait), the week's schedule
 * in the family's zone, recent classes with status and class length (never
 * the Zoom minutes: owner answer 8), progress (Sabaq / Sabqi / Manzil or the
 * course's own track; SOURCE PENDING), the teacher's remarks, homework and
 * report cards. "Report a problem" with a class opens a message to our team
 * about that class (owner answer 7: there is no teacher inbox).
 */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/p/children/[id]">): Promise<Metadata> {
  const { id } = await params;
  return familyMeta("Your child", `/p/children/${id}`);
}

export default async function ChildPage({ params, searchParams }: PageProps<"/p/children/[id]">) {
  const { id } = await params;
  const ctx = await familyContext(`/p/children/${id}`);
  const { view, zone, data } = ctx;
  const child = childOf(view, id);
  if (!child) notFound();
  const now = new Date(view.now);
  const today = ymdIn(zone, now);
  const progress = await data.progress.forStudent(child.id);
  const teacher = view.teachers.find((t) => t.id === child.teacherId) ?? null;
  const mine = view.sessions.filter((s) => s.studentId === child.id);
  const next = nextClass(mine, now.getTime());
  const forced = previewJoinState((await searchParams).join, ctx.preview);
  const upcoming = mine.filter((s) => s.state !== "ended" || s.id === next?.id).slice(0, 6);
  const recent = mine.filter((s) => s.state === "ended" && s.id !== next?.id).slice(-10).reverse();
  const stats = monthStats(mine, today.slice(0, 7), zone);
  const course = child.courseId ? courseById(child.courseId).label : "Weekend Ilm Program";
  const hifz = child.courseId === "quran-hifz" && progress?.juzDone;
  const current = hifz ? Number(/Juz (\d+)/.exec(progress.tracks[0]?.current ?? "")?.[1] ?? 0) || null : null;
  const seenStatuses = [...new Set(recent.map((s) => s.status).filter(Boolean))] as NonNullable<(typeof recent)[number]["status"]>[];

  return (
    <FamilyShell ctx={ctx} title={child.firstName} current={`/p/children/${child.id}`}>
      <div className="space-y-8">
        <ChildSwitcher items={view.children} current={child.id} />

        <header className="flex flex-wrap items-center gap-5">
          <div className="w-20 shrink-0 sm:w-24">
            <ArchFrame name={teacher?.name ?? course} decorative ratio="portrait" />
          </div>
          <div className="min-w-0 flex-1 basis-60">
            <h1 className="font-display text-heading-xl font-medium text-ink md:text-display-md">{child.firstName}</h1>
            <p className="mt-1 text-body text-ink-body">
              {course} · {child.daysPerWeek} {child.daysPerWeek === 1 ? "day" : "days"} a week · {child.minutes} min a class
            </p>
            {teacher ? <p className="text-ui text-ink-muted">Teacher: {teacher.name}</p> : null}
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-7">
            <Section title="Coming up" id="schedule" actions={<span className="text-ui text-ink-muted">Times in {zoneLabelIn(zone, now)}</span>}>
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
                            who={`${child.firstName}’s`}
                            ended={<span className="text-ui text-ink-muted">Ended · being checked</span>}
                          />
                        ) : undefined
                      }
                    />
                  ))}
                </ul>
              ) : (
                <Empty action={<MoreLink href={`/p/messages/new?child=${child.id}`}>Message our team</MoreLink>}>No class in the next two weeks. If that’s not right, please let us know.</Empty>
              )}
            </Section>
            {ctx.preview && next ? <JoinPreviewSwitch path={`/p/children/${child.id}`} current={forced} who="Families" /> : null}

            <Section title="Recent classes" id="classes">
              <p className="-mt-2 mb-3 text-ui text-ink-body tabular-nums">
                This month: {stats.held ? `${stats.attended} of ${stats.held} classes attended` : "no classes yet"}. A class the teacher missed, or that was not held, is never counted against {child.firstName}.
              </p>
              {recent.length ? (
                <>
                  <ul className="divide-y divide-rule border-y border-rule">
                    {recent.map((s) => (
                      <ClassRow
                        key={s.id}
                        s={s}
                        zone={zone}
                        action={
                          <MoreLink href={`/p/messages/new?child=${child.id}&class=${s.id}`}>
                            Report a problem<span className="sr-only"> with the class on {dateIn(new Date(s.startsAt), zone)}</span>
                          </MoreLink>
                        }
                      />
                    ))}
                  </ul>
                  <div className="mt-4">
                    <StatusLegend only={seenStatuses} />
                  </div>
                </>
              ) : (
                <Empty>No classes yet. The first one shows here after it ends.</Empty>
              )}
              <div className="mt-2">
                <MoreLink href="/p/attendance">The whole month</MoreLink>
              </div>
            </Section>

            {progress ? (
              <Section title="Homework" id="homework">
                <div className="space-y-4">
                  {ctx.preview ? <PreviewNote plain>Preview: sample homework. Where it will come from is still being decided.</PreviewNote> : null}
                  {progress.homework.length ? <HomeworkList items={progress.homework} /> : <Empty>No homework this week.</Empty>}
                </div>
              </Section>
            ) : null}
          </div>

          <div className="space-y-6 lg:col-span-5">
            {progress ? (
              <>
                <Section title="Progress" id="progress">
                  <div className="space-y-5">
                    {ctx.preview ? <PreviewNote plain>Preview: sample progress. Where progress will come from (teachers’ class updates, their Sheets, or our team) is still being decided.</PreviewNote> : null}
                    {hifz ? <JuzGrid done={progress.juzDone ?? []} current={current} /> : null}
                    <Tracks tracks={progress.tracks} />
                  </div>
                </Section>
                <Section title="From the teacher" id="remarks">
                  {progress.remarks.length ? <Remarks remarks={progress.remarks} zone={zone} /> : <Empty>The teacher’s notes show here after classes.</Empty>}
                </Section>
                <Section title="Report cards" id="reports">
                  {progress.reports.length ? (
                    <ul className="divide-y divide-rule">
                      {progress.reports.map((r) => (
                        <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4">
                          <span className="text-ui text-ink-body">{monthLong(r.month)}</span>
                          <MoreLink href={`/p/reports/${r.id}`}>
                            Read<span className="sr-only"> the report for {monthLong(r.month)}</span>
                          </MoreLink>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>The first report card arrives at the end of the first month.</Empty>
                  )}
                </Section>
              </>
            ) : null}
            <Section title="Details" id="details" tone="quiet">
              <dl className="grid grid-cols-2 gap-4">
                <Fact label="Course">{course}</Fact>
                <Fact label="Class length">{child.minutes} minutes</Fact>
                <Fact label="Days a week">{child.daysPerWeek}</Fact>
                <Fact label="Teacher">{teacher?.name ?? "Being arranged"}</Fact>
              </dl>
              <p className="mt-4 text-ui text-ink-body">To change days, times or the course, message our team. A change to the fee is always agreed with you first.</p>
              <MoreLink href={`/p/messages/new?child=${child.id}`}>Message our team about {child.firstName}</MoreLink>
            </Section>
          </div>
        </div>
      </div>
    </FamilyShell>
  );
}

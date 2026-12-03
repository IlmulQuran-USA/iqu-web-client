import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { courseById } from "@/content/pricing";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { Saved } from "@/components/family/fields";
import { HW_LABEL, JuzGrid, Remarks, StatusLegend, TajweedRubric, Tracks } from "@/components/family/learning";
import { HomeworkForm } from "@/components/family/LearnerForms";
import { JoinClassButton } from "@/components/family/JoinClassButton";
import { AttachmentLine, ChildSwitcher, ClassRow, Empty, Fact, JoinPreviewSwitch, MoreLink, PreviewNote, Section } from "@/components/family/ui";
import { dateIn, timeWithZone, zoneLabelIn } from "@/components/portal/format";
import { ArchFrame } from "@/components/ui/ArchFrame";
import { cn } from "@/lib/cn";
import { dayText, monthLong } from "@/lib/family/billing";
import { joinOpensAt, previewJoinState } from "@/lib/family/join";
import { homeworkWith, nextClass } from "@/lib/family/learner";
import { childOf, monthStats, ymdIn } from "@/lib/family/view";

/*
 * /p/children/[id]: one child (spec §7D.4; plan §4.3); read only except the homework hand-in. The id is
 * looked up only among the signed-in family's own children; anything else is
 * a 404, so one family can never open another's child. Course, teacher (a
 * monogram arch: no stock photo, no invented portrait), the week's schedule
 * in the family's zone, recent classes with status and class length (never
 * the Zoom minutes: owner answer 8), progress (Sabaq / Sabqi / Manzil or the
 * course's own track; SOURCE PENDING), the teacher's remarks, homework and
 * report cards. The parent hands in homework here for this child, who has no
 * login of their own (owner, 2 Dec 2026): the same form as /s/homework, sent
 * to our team and labelled "Handed in by <parent>". "Report a problem" with a class opens a message to our team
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
  const sp = await searchParams;
  const forced = previewJoinState(sp.join, ctx.preview);
  // Homework, with what was handed in for this child; one answer form at a time: the item asked for, or the first due.
  const homework = homeworkWith(progress?.homework ?? [], view.submissions.filter((x) => x.studentId === child.id));
  const sentHw = typeof sp.sent === "string" ? (homework.find((h) => h.id === sp.sent && h.submission) ?? null) : null;
  const due = homework.filter((h) => h.status === "due");
  const openHw = due.find((h) => h.id === sp.hw) ?? due[0] ?? null;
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
                  {ctx.preview ? <PreviewNote plain>Preview: sample homework. Where it will come from is still being decided. Nothing you hand in is sent to anyone.</PreviewNote> : null}
                  {sentHw ? (
                    <div role="status">
                      <Saved>
                        “{sentHw.title}” is handed in for {child.firstName}.{ctx.preview ? " Preview: it is kept for this session, and nothing was sent." : " It has gone to our team."}
                      </Saved>
                    </div>
                  ) : null}
                  {homework.length ? (
                    <ul className="divide-y divide-rule">
                      {homework.map((h) => (
                        <li key={h.id} id={h.id} className="scroll-mt-24 py-4 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <h3 className="font-medium text-ink">{h.title}</h3>
                            <span className={cn("inline-flex items-center rounded-chip px-2 py-0.5 text-ui-sm font-medium", HW_LABEL[h.status].tone)}>{HW_LABEL[h.status].text}</span>
                          </div>
                          <p className="mt-1 max-w-measure text-ui text-ink-body">{h.detail}</p>
                          <p className="mt-1 text-ui-sm text-ink-muted">Due {dayText(h.due)}</p>
                          {h.submission ? (
                            <div className="mt-3 rounded-card bg-surface-2 p-4">
                              <p className="text-ui text-ink-muted">
                                Handed in by {h.submission.by.name} on {dateIn(new Date(h.submission.at), zone)}
                              </p>
                              {h.submission.text ? <p className="mt-1 max-w-measure text-ui break-words whitespace-pre-line text-ink">{h.submission.text}</p> : null}
                              <AttachmentLine file={h.submission.file} preview={ctx.preview} />
                            </div>
                          ) : null}
                          {h.feedback ? <p className="mt-3 max-w-measure rounded-card bg-surface-2 px-3 py-2 text-ui text-ink-body">Teacher’s note: {h.feedback}</p> : null}
                          {h.status === "due" ? (
                            openHw?.id === h.id ? (
                              <div className="mt-4 border-t border-rule pt-4">
                                <HomeworkForm homeworkId={h.id} title={h.title} preview={ctx.preview} child={{ id: child.id, firstName: child.firstName }} />
                              </div>
                            ) : (
                              <div className="mt-2">
                                <MoreLink href={`/p/children/${child.id}?hw=${h.id}#${h.id}`}>
                                  Hand it in<span className="sr-only">: {h.title}</span>
                                </MoreLink>
                              </div>
                            )
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>No homework this week.</Empty>
                  )}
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
                {progress.tajweed?.length ? (
                  <Section title="Tajweed" id="tajweed">
                    <TajweedRubric skills={progress.tajweed} />
                  </Section>
                ) : null}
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

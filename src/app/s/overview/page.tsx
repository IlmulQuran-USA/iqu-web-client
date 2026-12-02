import { CircleAlert } from "lucide-react";
import { courseById } from "@/content/pricing";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { WeekStrip } from "@/components/family/learning";
import { NextClassCard } from "@/components/family/NextClassCard";
import { BillingNoticeBox, Empty, JoinPreviewSwitch, MoreLink, PreviewNote, ScholarshipCard, Section } from "@/components/family/ui";
import { dateIn, hijriIn, longDateIn } from "@/components/portal/format";
import { dayText, familyBilling, monthLong, usd } from "@/lib/family/billing";
import { previewJoinState } from "@/lib/family/join";
import { classesCompleted, homeworkWith, nextClass } from "@/lib/family/learner";
import { monthStats, ymdIn } from "@/lib/family/view";

/*
 * /s/overview: the adult learner's landing screen (spec §7D.3 "Overview";
 * plan §4.2; wireframe S1). Phones first: the greeting with the Gregorian
 * and Hijri dates; the next class (course, teacher, time in her own zone,
 * how soon, the Join button); four tiles (this month's attendance, the two
 * places she is in her course, classes completed); this week; the teacher's
 * latest remark; homework due; her plan. Her billing state, when it needs
 * her, comes first. She sees each class's status and length, never the Zoom
 * minutes (owner answer 8, applied to the adult learner as to a parent).
 */

export const instant = false;
export const metadata = learnerMeta("Overview", "/s/overview", "Your next class, this week, your progress and your plan.");

export default async function StudentOverviewPage({ searchParams }: PageProps<"/s/overview">) {
  const ctx = await learnerContext("/s/overview");
  const { view, zone, data, learner } = ctx;
  const student = learner.student;
  const now = new Date(view.now);
  const today = ymdIn(zone, now);
  const forced = previewJoinState((await searchParams).join, ctx.preview);
  const progress = await data.progress.forStudent(student.id);
  const next = nextClass(view.sessions, now.getTime());
  const teacher = view.teachers.find((t) => t.id === student.teacherId)?.name ?? null;
  const course = student.courseId ? courseById(student.courseId).label : "Weekend Ilm Program";
  const stats = monthStats(view.sessions, today.slice(0, 7), zone);
  const bill = view.billing ? familyBilling(view.billing, view.children, today, { base: "/s", self: true }) : null;
  const due = homeworkWith(progress?.homework ?? [], learner.submissions).filter((h) => h.status === "due");
  const remark = progress?.remarks[0] ?? null;
  const firstName = student.firstName;
  const tracks = progress?.tracks.slice(0, 2) ?? [];

  return (
    <FamilyShell ctx={ctx} title="Overview" current="/s/overview">
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-heading-xl font-medium text-ink md:text-display-md">As-salamu alaykum, {firstName}</h1>
          <p className="mt-1 text-body text-ink-body">
            {longDateIn(now, zone)} · {hijriIn(now, zone)}
          </p>
        </div>

        {bill?.notice && bill.notice.tone === "danger" ? (
          <section aria-labelledby="attention-title" className="rounded-card bg-warning-tint p-5">
            <h2 id="attention-title" className="flex items-center gap-2 font-sans text-body font-medium text-ink">
              <CircleAlert aria-hidden="true" strokeWidth={1.5} className="size-5 text-warning" />
              Needs your attention
            </h2>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 text-ui text-ink-body">
              <span className="min-w-0 flex-1 basis-64 py-1">{bill.notice.title}. Your classes continue while we sort it out together.</span>
              <MoreLink href="/s/billing">See what to do</MoreLink>
            </div>
          </section>
        ) : null}

        <div className="space-y-3">
          {next ? (
            <NextClassCard session={next} zone={zone} now={now} course={course} teacher={teacher} forced={forced} classHref={`/s/classroom/${next.id}`} headingId="next-class" />
          ) : (
            <Empty action={<MoreLink href="/s/messages/new?topic=course">Message our team</MoreLink>}>No class is scheduled in the next two weeks. If that’s not right, please let us know.</Empty>
          )}
          {ctx.preview && next ? <JoinPreviewSwitch path="/s/overview" current={forced} who="Students" /> : null}
        </div>

        <section aria-labelledby="glance-title">
          <h2 id="glance-title" className="sr-only">
            At a glance
          </h2>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-card bg-surface-2 p-4">
              <dt className="text-ui text-ink-muted">{monthLong(today.slice(0, 7)).split(" ")[0]} so far</dt>
              <dd className="mt-1 text-body font-medium text-ink tabular-nums">{stats.held ? `${stats.attended} of ${stats.held} classes` : "No classes yet"}</dd>
            </div>
            {tracks.map((t) => (
              <div key={t.label} className="rounded-card bg-surface-2 p-4">
                <dt className="text-ui text-ink-muted">{t.label}</dt>
                <dd className="mt-1 text-body font-medium text-pretty text-ink">{t.current}</dd>
              </div>
            ))}
            <div className="rounded-card bg-surface-2 p-4">
              <dt className="text-ui text-ink-muted">Classes completed</dt>
              <dd className="mt-1 text-body font-medium text-ink tabular-nums">{classesCompleted(view.sessions)}</dd>
            </div>
          </dl>
          {ctx.preview && tracks.length ? (
            <p className="mt-2 text-ui-sm text-ink-muted">Preview: sample progress. Where progress will come from is still being decided.</p>
          ) : null}
        </section>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-7">
            <Section title="This week" id="week" actions={<MoreLink href="/s/schedule">Your schedule</MoreLink>}>
              <WeekStrip sessions={view.sessions} zone={zone} today={today} label="Your classes this week" />
              <p className="mt-4 text-ui text-ink-body">
                Was there a problem with a class?{" "}
                <MoreLink href="/s/schedule#recent" className="align-middle">
                  Tell us about it
                </MoreLink>
              </p>
            </Section>

            <Section title="Homework due" id="homework" actions={<MoreLink href="/s/homework">All homework</MoreLink>}>
              {due.length ? (
                <ul className="divide-y divide-rule">
                  {due.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 first:pt-0">
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{h.title}</span>
                        <span className="block text-ui text-ink-muted">Due {dayText(h.due)}</span>
                      </span>
                      <MoreLink href={`/s/homework?item=${h.id}#${h.id}`}>
                        Hand it in<span className="sr-only">: {h.title}</span>
                      </MoreLink>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nothing due. Your teacher sets homework after class.</Empty>
              )}
            </Section>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Section title="From your teacher" id="remark">
              {remark ? (
                <figure>
                  <blockquote className="text-body text-pretty text-ink">“{remark.text}”</blockquote>
                  <figcaption className="mt-2 text-ui text-ink-muted">
                    {remark.teacher} · {dateIn(new Date(remark.at), zone)}
                  </figcaption>
                </figure>
              ) : (
                <Empty>Your teacher’s notes show here after your classes.</Empty>
              )}
              {ctx.preview && remark ? <div className="mt-3"><PreviewNote plain>Preview: a sample note from the teacher.</PreviewNote></div> : null}
              <div className="mt-2">
                <MoreLink href="/s/progress">Your progress</MoreLink>
              </div>
            </Section>

            <Section title="Your plan" id="plan" actions={<MoreLink href="/s/billing">Billing</MoreLink>}>
              <p className="text-ui text-ink-body">
                {course} · {student.daysPerWeek} {student.daysPerWeek === 1 ? "day" : "days"} a week · {student.minutes} min a class
              </p>
              {bill?.notice && bill.notice.tone !== "danger" ? (
                <div className="mt-4">
                  <BillingNoticeBox notice={{ ...bill.notice, actions: [] }} headingLevel={3} />
                </div>
              ) : null}
              {bill?.scholarships.length ? (
                <div className="mt-4">
                  <ScholarshipCard name={student.firstName} course={course} fund={bill.scholarships[0].fund} compact self />
                </div>
              ) : bill?.lines.length ? (
                <p className="mt-3 text-ui text-ink-body">
                  <span className="font-medium text-ink tabular-nums">{usd(bill.lines[0].monthlyCents)} a month</span>
                  {bill.nextCharge ? (
                    <>
                      {" "}
                      · next payment on <span className="font-medium text-ink">{dayText(bill.nextCharge.on)}</span>
                    </>
                  ) : null}
                  {bill.method ? ` · ${bill.method.brand} ending ${bill.method.last4}` : ""}
                </p>
              ) : null}
            </Section>
          </div>
        </div>
      </div>
    </FamilyShell>
  );
}

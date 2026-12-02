import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { courseById } from "@/content/pricing";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { MonthCalendar, StatusLegend, WeekStrip } from "@/components/family/learning";
import { NextClassCard } from "@/components/family/NextClassCard";
import { EnrollSibling } from "@/components/family/small-forms";
import { BillingNoticeBox, ChildSwitcher, JoinPreviewSwitch, MoreLink, ScholarshipCard, Section } from "@/components/family/ui";
import { hijriIn, longDateIn, shortDayIn, timeWithZone } from "@/components/portal/format";
import type { FamilySession } from "@/data/contracts/family";
import { dayText, familyBilling, helpText, monthLong, usd } from "@/lib/family/billing";
import { previewJoinState } from "@/lib/family/join";
import { nextClass } from "@/lib/family/learner";
import { siblingSeed } from "@/lib/family/sibling";
import { attentionItems, monthStats, ymdIn } from "@/lib/family/view";

/*
 * /p/overview: the family's landing screen (spec §7D.4 "Overview"; plan
 * §4.3). Phones first (parents mostly use phones): what needs the family's
 * attention (no box at all when nothing does), one card per child (course,
 * teacher, next class in the family's zone, this week, this month's
 * attendance, where they are, the teacher's latest remark), the latest
 * report cards, the family's billing in one line per paying child (no
 * sibling line, PRODUCT decision 2; a fully funded child is a scholarship
 * card, never a $0 line), and "Enroll another child". Parents see each
 * class's status and length, never the minutes (owner answer 8).
 */

export const instant = false;
export const metadata = familyMeta("Overview", "/p/overview", "Your children’s classes, attendance, progress and billing.");

export default async function ParentOverviewPage({ searchParams }: PageProps<"/p/overview">) {
  const ctx = await familyContext("/p/overview");
  const { view, zone, data } = ctx;
  const now = new Date(view.now);
  // The preview's ?join= state applies to the family's soonest class only (one filled button per view).
  const forced = previewJoinState((await searchParams).join, ctx.preview);
  const soonest = nextClass(view.sessions, now.getTime());
  const today = ymdIn(zone, now);
  const month = today.slice(0, 7);
  const progress = await Promise.all(view.children.map((c) => data.progress.forStudent(c.id)));
  const bill = view.billing ? familyBilling(view.billing, view.children, today) : null;
  const items = attentionItems(view, now, zone, { day: (iso) => shortDayIn(new Date(iso), zone), time: (iso) => timeWithZone(new Date(iso), zone) });
  if (bill?.notice && bill.notice.tone === "danger") items.unshift({ id: "billing", text: bill.notice.title + ".", href: "/p/billing", link: "See what to do" });
  const teacher = (id: string | null) => view.teachers.find((t) => t.id === id)?.name ?? null;
  const firstName = view.profile.guardianName.split(" ")[0];
  const monthSeen = [...new Set(view.sessions.filter((s) => ymdIn(zone, new Date(s.startsAt)).startsWith(month)).map((s) => s.status).filter(Boolean))] as NonNullable<FamilySession["status"]>[];
  const reports = progress
    .flatMap((p) => p?.reports ?? [])
    .sort((a, b) => b.month.localeCompare(a.month))
    .filter((r, _, all) => r.month === all[0]?.month);

  return (
    <FamilyShell ctx={ctx} title="Overview" current="/p/overview">
      <div className="space-y-8">
        <div className="space-y-4">
          <div>
            <h1 className="font-display text-heading-xl font-medium text-ink md:text-display-md">As-salamu alaykum, {firstName}</h1>
            <p className="mt-1 text-body text-ink-body">
              {longDateIn(now, zone)} · {hijriIn(now, zone)}
            </p>
          </div>
          <ChildSwitcher items={view.children} current="all" />
        </div>

        {items.length ? (
          <section aria-labelledby="attention-title" className="rounded-card bg-warning-tint p-5">
            <h2 id="attention-title" className="flex items-center gap-2 font-sans text-body font-medium text-ink">
              <CircleAlert aria-hidden="true" strokeWidth={1.5} className="size-5 text-warning" />
              Needs your attention
            </h2>
            <ul className="mt-2 divide-y divide-warning/20">
              {items.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2 text-ui text-ink-body">
                  <span className="min-w-0 flex-1 basis-64 py-1">{a.text}</span>
                  <MoreLink href={a.href}>{a.link}</MoreLink>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          {view.children.map((child, i) => {
            const mine = view.sessions.filter((s) => s.studentId === child.id);
            const next = nextClass(mine, now.getTime());
            const stats = monthStats(mine, month, zone);
            const p = progress[i];
            const course = child.courseId ? courseById(child.courseId).label : "Weekend Ilm Program";
            const remark = p?.remarks[0];
            return (
              <section key={child.id} aria-labelledby={`child-${child.id}`} className="flex flex-col rounded-card border border-rule p-5 sm:p-6">
                <h2 id={`child-${child.id}`} className="font-display text-heading-lg font-medium text-ink">
                  {child.firstName}
                  <span className="font-sans text-body font-normal text-ink-muted">, {child.age}</span>
                </h2>
                <p className="mt-1 text-ui text-ink-body">
                  {course} · {child.daysPerWeek} {child.daysPerWeek === 1 ? "day" : "days"} a week · {child.minutes} min
                  {teacher(child.teacherId) ? ` · ${teacher(child.teacherId)}` : ""}
                </p>
                {child.status === "left" ? <p className="mt-2 text-ui text-ink-muted">Classes have ended. Their reports and receipts stay here.</p> : null}

                <div className="mt-4">
                  {next ? (
                    <NextClassCard
                      session={next}
                      zone={zone}
                      now={now}
                      course={course}
                      teacher={teacher(child.teacherId)}
                      forced={next.id === soonest?.id ? forced : null}
                      who={`${child.firstName}’s`}
                      headingId={`next-${child.id}`}
                      heading={`${child.firstName}’s next class`}
                      compact
                    />
                  ) : (
                    <div className="rounded-card bg-surface-2 p-4">
                      <p className="text-ui text-ink-muted">Next class</p>
                      <p className="mt-1 text-ink-body">No class in the next two weeks.</p>
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  <p className="text-ui text-ink-muted">This week</p>
                  <div className="mt-1">
                    <WeekStrip sessions={mine} zone={zone} today={today} label={`${child.firstName}’s classes this week`} />
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-ui text-ink-muted">{monthLong(month).split(" ")[0]} so far</dt>
                    <dd className="mt-0.5 text-body text-ink tabular-nums">{stats.held ? `${stats.attended} of ${stats.held} classes attended` : "No classes yet"}</dd>
                  </div>
                  {p?.tracks[0] ? (
                    <div>
                      <dt className="text-ui text-ink-muted">{p.tracks[0].label}</dt>
                      <dd className="mt-0.5 text-body text-ink">{p.tracks[0].current}</dd>
                    </div>
                  ) : null}
                </dl>

                {ctx.preview && (p?.tracks[0] || remark) ? <p className="mt-3 text-ui-sm text-ink-muted">Preview: sample progress and teacher’s note.</p> : null}
                {remark ? (
                  <figure className="mt-4 border-t border-rule pt-4">
                    <blockquote className="text-ui text-pretty text-ink-body">“{remark.text}”</blockquote>
                    <figcaption className="mt-1 text-ui-sm text-ink-muted">{remark.teacher}</figcaption>
                  </figure>
                ) : null}
                <div className="mt-auto pt-2">
                  <MoreLink href={`/p/children/${child.id}`}>{child.firstName}’s classes and progress</MoreLink>
                </div>
              </section>
            );
          })}
        </div>

        {ctx.preview && soonest ? <JoinPreviewSwitch path="/p/overview" current={forced} who="Families" /> : null}

        {view.children.length ? (
          <Section title={`${monthLong(month)} at a glance`} id="month" actions={<MoreLink href="/p/attendance">Attendance</MoreLink>}>
            <div className="grid gap-6 lg:grid-cols-2">
              {view.children.map((child) => (
                <div key={child.id}>
                  <h3 className="font-sans text-body font-medium text-ink">{child.firstName}</h3>
                  <div className="mt-2">
                    <MonthCalendar month={month} sessions={view.sessions.filter((s) => s.studentId === child.id)} zone={zone} today={today} caption={`${child.firstName}’s classes in ${monthLong(month)}`} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <StatusLegend only={monthSeen} />
              <p className="flex items-center gap-1.5 text-ui-sm text-ink-body">
                <span aria-hidden="true" className="inline-flex size-5 rounded-pill border border-dashed border-field-border" />
                Upcoming, or being checked
              </p>
              <p className="text-ui text-ink-muted">A class the teacher missed, or that was not held, is never counted against your child.</p>
            </div>
          </Section>
        ) : null}

        {reports.length ? (
          <Section title="Latest reports" id="reports" actions={<MoreLink href="/p/reports">All reports</MoreLink>}>
            <ul className="divide-y divide-rule">
              {reports.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
                  <span className="text-ui text-ink-body">
                    <span className="font-medium text-ink">{view.children.find((c) => c.id === r.studentId)?.firstName}</span> · {monthLong(r.month)} · {r.attended} of {r.classes} classes
                  </span>
                  <MoreLink href={`/p/reports/${r.id}`}>
                    Read the report<span className="sr-only"> for {view.children.find((c) => c.id === r.studentId)?.firstName}, {monthLong(r.month)}</span>
                  </MoreLink>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {bill ? (
          <Section title="Billing" id="billing" actions={<MoreLink href="/p/billing">Manage billing</MoreLink>}>
            <div className="space-y-4">
              {bill.notice && bill.notice.tone !== "danger" ? <BillingNoticeBox notice={{ ...bill.notice, actions: [] }} headingLevel={3} /> : null}
              {bill.lines.length ? (
                <>
                  <ul className="divide-y divide-rule">
                    {bill.lines.map((l) => (
                      <li key={l.studentId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                        <span className="min-w-0">
                          <span className="font-medium text-ink">{l.name}</span>
                          <span className="text-ink-body"> · {l.course}</span>
                          {l.help ? (
                            <span className="block text-ui text-ink-muted">
                              {helpText(l.help)} · {usd(l.fullCents)} <span aria-hidden="true">→</span>
                              <span className="sr-only">, now</span> {usd(l.monthlyCents)}
                            </span>
                          ) : null}
                        </span>
                        <span className="font-medium text-ink tabular-nums">{usd(l.monthlyCents)} a month</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-ui text-ink-body">
                    {bill.nextCharge ? (
                      <>
                        Next payment <span className="font-medium text-ink">{usd(bill.nextCharge.totalCents)}</span> on <span className="font-medium text-ink">{dayText(bill.nextCharge.on)}</span>
                      </>
                    ) : (
                      "No payment is scheduled."
                    )}
                    {bill.method ? ` · ${bill.method.brand} ending ${bill.method.last4}` : ""}
                  </p>
                </>
              ) : null}
              {bill.scholarships.map((sc) => (
                <ScholarshipCard key={sc.studentId} name={sc.name} course={sc.course} fund={sc.fund} compact />
              ))}
            </div>
          </Section>
        ) : null}

        <section aria-labelledby="sibling-title" className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-surface-2 p-5 sm:p-6">
          <div className="min-w-0 flex-1 basis-72">
            <h2 id="sibling-title" className="font-display text-heading-md font-medium text-ink">
              Another child ready to learn?
            </h2>
            <p className="mt-1 max-w-measure text-ui text-ink-body">
              We fill in your details; you tell us about your child. Their classes join your family’s one billing account, and you can ask for help with the fee as always.
            </p>
          </div>
          <EnrollSibling seed={siblingSeed(view.family, view.profile)} />
        </section>

        <p className="text-ui text-ink-muted">
          Questions? <Link href="/p/messages/new" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Message our team</Link>.
        </p>
      </div>
    </FamilyShell>
  );
}

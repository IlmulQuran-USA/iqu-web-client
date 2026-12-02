import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { courseById } from "@/content/pricing";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { DeviceCheck } from "@/components/family/DeviceCheck";
import { HomeworkList } from "@/components/family/learning";
import { NextClassCard } from "@/components/family/NextClassCard";
import { Empty, MoreLink, PageHead, PreviewNote, ReadOnlyFact, Section } from "@/components/family/ui";
import { AttendanceStatusBadge } from "@/components/portal/AttendanceStatusBadge";
import { dateIn, longDateIn, timeWithZone } from "@/components/portal/format";
import { joinState, previewJoinState } from "@/lib/family/join";
import { homeworkWith } from "@/lib/family/learner";

/*
 * /s/classroom/[sessionId] (spec §7D.3; plan §4.2): one of her own classes,
 * before and after. Before (and while it runs): the device check (camera,
 * microphone, connection; browser checks only, nothing recorded), then
 * Join. After: the status and the class length as system facts (never the
 * Zoom minutes: owner answer 8 applied to the adult learner), the teacher's
 * note from that day, homework set, and Report a problem. A class that was
 * not held, or that her teacher missed, says so and that it is never
 * counted against her. The id is looked up among her own classes only;
 * anyone else's is a 404 (the proxy answers with a real 404 status).
 */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/s/classroom/[sessionId]">): Promise<Metadata> {
  const { sessionId } = await params;
  return learnerMeta("Class", `/s/classroom/${sessionId}`);
}

const ymdOf = (iso: string, zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

export default async function ClassroomPage({ params, searchParams }: PageProps<"/s/classroom/[sessionId]">) {
  const { sessionId } = await params;
  const ctx = await learnerContext(`/s/classroom/${sessionId}`);
  const { view, zone, data, learner } = ctx;
  const session = view.sessions.find((s) => s.id === sessionId);
  if (!session) notFound();
  const now = new Date(view.now);
  const forced = previewJoinState((await searchParams).join, ctx.preview);
  const state = forced ?? joinState(session.startsAt, session.minutes, now.getTime());
  const before = state !== "ended" && session.state !== "ended";
  const start = new Date(session.startsAt);
  const student = learner.student;
  const course = student.courseId ? courseById(student.courseId).label : "Weekend Ilm Program";
  const teacher = view.teachers.find((t) => t.id === session.teacherId)?.name ?? null;
  const progress = before ? null : await data.progress.forStudent(student.id);
  const day = ymdOf(session.startsAt, zone);
  const remark = progress?.remarks.find((r) => ymdOf(r.at, zone) === day) ?? null;
  const homework = homeworkWith(progress?.homework ?? [], learner.submissions);
  const notHeld = session.status === "class-not-held" || session.status === "teacher-no-show";

  return (
    <FamilyShell ctx={ctx} title="Class" current="/s/schedule">
      <div className="space-y-6">
        <MoreLink href="/s/schedule">Your schedule</MoreLink>
        <PageHead title={`${course}, ${dateIn(start, zone)}`} lead={`${longDateIn(start, zone)} · ${timeWithZone(start, zone)} · ${session.minutes} minutes${teacher ? ` · with ${teacher}` : ""}`} />

        {before ? (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <NextClassCard session={session} zone={zone} now={now} course={course} teacher={teacher} forced={forced} headingId="join-title" heading="Join this class" />
            </div>
            <div className="lg:col-span-5">
              <Section title="Before you join" id="check">
                <DeviceCheck />
              </Section>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="space-y-6 lg:col-span-7">
              <Section title="How the class went" id="summary">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <ReadOnlyFact label="Status">{session.status ? <AttendanceStatusBadge status={session.status} /> : "Being checked"}</ReadOnlyFact>
                  <ReadOnlyFact label="Class length">{session.minutes} minutes</ReadOnlyFact>
                </dl>
                {notHeld ? (
                  <p className="mt-4 text-ui text-ink-body">
                    {session.status === "teacher-no-show" ? "Your teacher could not take this class." : "This class was not held."} It is never counted against you. To ask about a make-up class, message our team.
                  </p>
                ) : !session.status ? (
                  <p className="mt-4 text-ui text-ink-body">The status shows here once the class has been checked, usually within a day.</p>
                ) : null}
                <p className="mt-4 text-ui text-ink-body">
                  Was something wrong with this class?{" "}
                  <MoreLink href={`/s/messages/new?class=${session.id}`} className="align-middle">
                    Report a problem
                  </MoreLink>
                </p>
              </Section>

              {!notHeld ? (
                <Section title="From your teacher" id="remark">
                  {remark ? (
                    <figure>
                      <blockquote className="max-w-measure text-body text-pretty text-ink">“{remark.text}”</blockquote>
                      <figcaption className="mt-1 text-ui text-ink-muted">{remark.teacher}</figcaption>
                    </figure>
                  ) : (
                    <Empty>No note from your teacher for this class.</Empty>
                  )}
                  {ctx.preview && remark ? (
                    <div className="mt-3">
                      <PreviewNote plain>Preview: a sample note. Where class notes will come from is still being decided.</PreviewNote>
                    </div>
                  ) : null}
                </Section>
              ) : null}
            </div>
            <div className="space-y-6 lg:col-span-5">
              <Section title="Homework" id="homework" actions={<MoreLink href="/s/homework">All homework</MoreLink>}>
                {homework.length ? <HomeworkList items={homework.slice(0, 2)} /> : <Empty>No homework right now.</Empty>}
              </Section>
            </div>
          </div>
        )}
      </div>
    </FamilyShell>
  );
}

import { courseById } from "@/content/pricing";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { Empty, Fact, MoreLink, PageHead, Section } from "@/components/family/ui";
import { timeWithZone, zoneLabelIn } from "@/components/portal/format";
import { ArchFrame } from "@/components/ui/ArchFrame";

/*
 * /s/course: her course and her teacher (plan §4.2 nav "Course and
 * teacher"; spec §7D.3). The course, the weekly pattern in her own zone
 * (read from her upcoming regular classes), the class length, her teacher as
 * an arch monogram (no stock photo, no invented portrait or biography), and
 * how to change days or times (our team arranges every change, owner
 * answer 7). The public course page has the full description.
 */

export const instant = false;
export const metadata = learnerMeta("Course and teacher", "/s/course", "Your course, your teacher and your weekly classes.");

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default async function CoursePage() {
  const ctx = await learnerContext("/s/course");
  const { view, zone, learner } = ctx;
  const student = learner.student;
  const now = new Date(view.now);
  const course = student.courseId ? courseById(student.courseId) : null;
  const teacher = view.teachers.find((t) => t.id === student.teacherId) ?? null;

  // The weekly pattern: each weekday and start time of her upcoming regular classes, in her zone.
  const dayOf = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long" }).format(new Date(iso));
  const pattern = new Map<string, string>();
  for (const s of view.sessions.filter((x) => x.state === "upcoming" && x.kind === "regular")) {
    const d = dayOf(s.startsAt);
    if (!pattern.has(d)) pattern.set(d, timeWithZone(new Date(s.startsAt), zone));
  }
  const week = WEEKDAYS.filter((d) => pattern.has(d)).map((d) => ({ day: d, time: pattern.get(d)! }));

  return (
    <FamilyShell ctx={ctx} title="Course and teacher" current="/s/course">
      <div className="space-y-6">
        <PageHead title={course?.label ?? "Weekend Ilm Program"} lead={`${student.daysPerWeek} ${student.daysPerWeek === 1 ? "day" : "days"} a week · ${student.minutes} minutes a class`} />

        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-7">
            <Section title="Your weekly classes" id="week" actions={<span className="text-ui text-ink-muted">Times in {zoneLabelIn(zone, now)}</span>}>
              {week.length ? (
                <ul className="divide-y divide-rule">
                  {week.map((w) => (
                    <li key={w.day} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3 first:pt-0">
                      <span className="font-medium text-ink">{w.day}</span>
                      <span className="text-ink-body tabular-nums">
                        {w.time} · {student.minutes} min
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Your class times are being arranged. Our team will let you know.</Empty>
              )}
              <p className="mt-4 text-ui text-ink-body">To move one class, ask us from your schedule. To change your days or times for good, message our team. A change to the fee is always agreed with you first.</p>
              <div className="flex flex-wrap gap-x-6">
                <MoreLink href="/s/schedule/reschedule">Move one class</MoreLink>
                <MoreLink href="/s/messages/new?topic=course">Message our team</MoreLink>
              </div>
            </Section>

            {course ? (
              <Section title="About the course" id="about" tone="quiet">
                <p className="text-ui text-ink-body">What the course covers, how it is taught and what you finish with are on the course page.</p>
                <MoreLink href={course.href}>{course.label}: the course page</MoreLink>
              </Section>
            ) : null}
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Section title="Your teacher" id="teacher">
              {teacher ? (
                <div className="flex items-center gap-4">
                  <div className="w-16 shrink-0">
                    <ArchFrame name={teacher.name} decorative ratio="portrait" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-heading-md font-medium text-ink">{teacher.name}</p>
                    <p className="text-ui text-ink-body">Teaches your {course?.label ?? "Weekend Ilm Program"} classes</p>
                  </div>
                </div>
              ) : (
                <Empty>Your teacher is being arranged. We will let you know as soon as it is settled.</Empty>
              )}
              <p className="mt-4 text-ui text-ink-body">Questions for your teacher go to our team, who pass them on and reply within 2 working days.</p>
            </Section>

            <Section title="Details" id="details" tone="quiet">
              <dl className="grid grid-cols-2 gap-4">
                <Fact label="Course">{course?.label ?? "Weekend Ilm Program"}</Fact>
                <Fact label="Class length">{student.minutes} minutes</Fact>
                <Fact label="Days a week">{student.daysPerWeek}</Fact>
                <Fact label="Your time zone">{zoneLabelIn(zone, now)}</Fact>
              </dl>
            </Section>
          </div>
        </div>
      </div>
    </FamilyShell>
  );
}

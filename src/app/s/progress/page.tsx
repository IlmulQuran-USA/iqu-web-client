import { courseById } from "@/content/pricing";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { JuzGrid, Remarks, TajweedRubric, Tracks } from "@/components/family/learning";
import { Empty, MoreLink, PageHead, PreviewNote, Section } from "@/components/family/ui";
import { dayText } from "@/lib/family/billing";

/*
 * /s/progress (spec §7D.3 "the differentiator"; plan §4.2): where she is in
 * her course, the course's own tracks (Sabaq / Sabqi / Manzil for Quran
 * courses; the meaning and word ranges for Tarjuma), the 30-juz grid only
 * for Hifz, the milestones she has reached (oldest first, as a timeline),
 * and her teacher's notes. Progress is SOURCE PENDING
 * (src/data/contracts/progress.ts): read only through its contract, marked
 * as sample in the preview, and an honest empty state when there is none.
 */

export const instant = false;
export const metadata = learnerMeta("Progress", "/s/progress", "Where you are in your course, and how far you have come.");

export default async function ProgressPage() {
  const ctx = await learnerContext("/s/progress");
  const { zone, data, learner } = ctx;
  const student = learner.student;
  const progress = await data.progress.forStudent(student.id);
  const course = student.courseId ? courseById(student.courseId).label : "Weekend Ilm Program";
  const hifz = student.courseId === "quran-hifz" && progress?.juzDone;
  const current = hifz ? Number(/Juz (\d+)/.exec(progress.tracks[0]?.current ?? "")?.[1] ?? 0) || null : null;
  const empty = !progress || (!progress.tracks.length && !progress.milestones.length && !progress.remarks.length);

  return (
    <FamilyShell ctx={ctx} title="Progress" current="/s/progress">
      <div className="space-y-6">
        <PageHead title="Your progress" lead={`${course}: where you are now, and the steps you have reached.`} />
        {ctx.preview && !empty ? <PreviewNote>Preview: sample progress. Where progress will come from (your teacher’s class updates, their sheets, or our team) is still being decided.</PreviewNote> : null}

        {empty ? (
          <Empty>Your progress appears here after your first class record.</Empty>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div className="space-y-6 lg:col-span-7">
              {progress.tracks.length ? (
                <Section title="Where you are now" id="now">
                  <div className="space-y-5">
                    {hifz ? <JuzGrid done={progress.juzDone ?? []} current={current} /> : null}
                    <Tracks tracks={progress.tracks} />
                  </div>
                </Section>
              ) : null}

              {progress.tajweed?.length ? (
                <Section title="Tajweed" id="tajweed">
                  <TajweedRubric skills={progress.tajweed} />
                </Section>
              ) : null}

              <Section title="From your teacher" id="remarks">
                {progress.remarks.length ? <Remarks remarks={progress.remarks} zone={zone} /> : <Empty>Your teacher’s notes show here after your classes.</Empty>}
              </Section>
            </div>

            <div className="space-y-6 lg:col-span-5">
              <Section title="Milestones" id="milestones">
                {progress.milestones.length ? (
                  <ol className="relative space-y-5 border-l border-rule pl-5">
                    {[...progress.milestones].reverse().map((m) => (
                      <li key={`${m.on}-${m.title}`} className="relative">
                        <span aria-hidden="true" className="absolute top-1.5 -left-[1.6875rem] size-3 rounded-pill border-2 border-paper bg-ink" />
                        <p className="text-ui-sm text-ink-muted tabular-nums">{dayText(m.on)}</p>
                        <p className="mt-0.5 text-ui text-pretty text-ink">{m.title}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <Empty>Each step you reach is added here.</Empty>
                )}
              </Section>
              <Section title="More" id="more" tone="quiet">
                <div className="flex flex-col">
                  <MoreLink href="/s/reports">Monthly reports</MoreLink>
                  <MoreLink href="/s/certificates">Certificates</MoreLink>
                  <MoreLink href="/s/homework">Homework</MoreLink>
                </div>
              </Section>
            </div>
          </div>
        )}
      </div>
    </FamilyShell>
  );
}

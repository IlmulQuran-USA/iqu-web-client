import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { RescheduleForm } from "@/components/family/LearnerForms";
import { Empty, MoreLink, PageHead } from "@/components/family/ui";
import { shortDayIn, timeWithZone } from "@/components/portal/format";

/*
 * /s/schedule/reschedule (plan §4.2 "Request reschedule"): which class, the
 * times that suit her and a note, sent to our team as a message (owner
 * answer 7: the team arranges every change and replies in the
 * conversation). Her own upcoming classes only, each in her own zone.
 * Nothing moves until the team confirms.
 */

export const instant = false;
export const metadata = learnerMeta("Request a reschedule", "/s/schedule/reschedule");

export default async function ReschedulePage({ searchParams }: PageProps<"/s/schedule/reschedule">) {
  const ctx = await learnerContext("/s/schedule/reschedule");
  const { view, zone } = ctx;
  const classes = view.sessions
    .filter((s) => s.state === "upcoming")
    .map((s) => ({ id: s.id, label: `${shortDayIn(new Date(s.startsAt), zone)} · ${timeWithZone(new Date(s.startsAt), zone)} · ${s.minutes} min${s.kind === "makeup" ? " · make-up" : ""}` }));
  const asked = String((await searchParams).class ?? "");

  return (
    <FamilyShell ctx={ctx} title="Request a reschedule" current="/s/schedule">
      <div className="max-w-form space-y-6">
        <MoreLink href="/s/schedule">Your schedule</MoreLink>
        <PageHead
          title="Request a reschedule"
          lead="Tell us which class to move and when suits you. Our team replies within 2 working days with a new time agreed with your teacher. Your class stays as it is until then."
        />
        {classes.length ? (
          <RescheduleForm classes={classes} chosen={classes.some((c) => c.id === asked) ? asked : undefined} />
        ) : (
          <Empty action={<MoreLink href="/s/messages/new?topic=course">Message our team</MoreLink>}>You have no upcoming class to move right now.</Empty>
        )}
        <p className="text-ui text-ink-muted">To change your days or times for good, message our team instead. A change to the fee is always agreed with you first.</p>
      </div>
    </FamilyShell>
  );
}

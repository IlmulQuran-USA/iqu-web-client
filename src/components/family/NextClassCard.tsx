import { JoinClassButton } from "@/components/family/JoinClassButton";
import { MoreLink } from "@/components/family/ui";
import { dateIn, shortDayIn, timeWithZone, untilText } from "@/components/portal/format";
import { ArchFrame } from "@/components/ui/ArchFrame";
import type { FamilySession } from "@/data/contracts/family";
import { joinOpensAt, joinState, type JoinState } from "@/lib/family/join";

/*
 * NextClassCard (plan §8; spec §7D.3): the course, the teacher (an arch
 * monogram: no stock photo, no invented portrait), the time in the person's
 * own zone with its label, how soon, and the JoinClassButton. When the class
 * has ended (only reachable in the preview's ?join=ended, or when the page
 * sits open past the class) the button gives way to a short summary with a
 * link to the class page. No class at all is the page's own empty state.
 */

export function NextClassCard({
  session,
  zone,
  now,
  course,
  teacher,
  forced,
  who = "your",
  classHref,
  headingId,
  heading = "Next class",
  compact = false,
}: {
  session: FamilySession;
  zone: string;
  now: Date;
  course: string;
  teacher: string | null;
  forced: JoinState | null;
  /** "your", or a child's name with its possessive. */
  who?: string;
  /** The class's own page (the learner's classroom), when there is one. */
  classHref?: string;
  headingId: string;
  heading?: string;
  /** Inside a child's card on the family overview: no portrait, smaller type. */
  compact?: boolean;
}) {
  const start = new Date(session.startsAt);
  const state = forced ?? joinState(session.startsAt, session.minutes, now.getTime());
  const when =
    state === "live"
      ? "In progress now"
      : `${shortDayIn(start, zone)} · ${timeWithZone(start, zone)}`;

  const H = compact ? "h3" : "h2";
  const ended = (
    <div className="space-y-1">
      <p className="text-ui text-ink-body">
        This class has ended. Its status shows {who === "your" ? "on your schedule" : "under Attendance"} once it has been checked.
      </p>
      {classHref ? (
        <MoreLink href={classHref}>
          See the class<span className="sr-only"> on {dateIn(start, zone)}</span>
        </MoreLink>
      ) : null}
    </div>
  );

  return (
    <section aria-labelledby={headingId} className={compact ? "rounded-card bg-surface-2 p-4" : "rounded-card border border-rule bg-paper p-5 sm:p-6"}>
      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
        {compact ? null : (
          <div className="w-16 shrink-0 sm:w-20">
            <ArchFrame name={teacher ?? course} decorative ratio="portrait" />
          </div>
        )}
        <div className="min-w-0 flex-1 basis-56">
          <H id={headingId} className="font-sans text-ui font-medium text-ink-muted">
            {heading}
          </H>
          {compact ? null : <p className="mt-1 font-display text-heading-lg font-medium text-ink">{course}</p>}
          {teacher && !compact ? <p className="text-ui text-ink-body">with {teacher}</p> : null}
          <p className={compact ? "mt-1 font-medium text-ink tabular-nums" : "mt-3 text-body font-medium text-ink tabular-nums"}>
            {when}
            <span className="font-normal text-ink-body">
              {" "}
              · {session.minutes} min{session.kind === "makeup" ? " · make-up class" : ""}
            </span>
          </p>
          {/* How soon, within the day only: further out, the day and time say it better than "in 131 h". */}
          {state === "disabled" && !forced && start.getTime() - now.getTime() < 86_400_000 ? <p className="text-ui text-ink-muted">Starts {untilText(now, start)}</p> : null}
        </div>
      </div>
      <div className={compact ? "mt-3" : "mt-4"}>
        <JoinClassButton
          sessionId={session.id}
          startsAt={session.startsAt}
          minutes={session.minutes}
          opensText={timeWithZone(joinOpensAt(session.startsAt), zone)}
          serverNow={now.getTime()}
          forced={forced}
          who={who}
          ended={ended}
        />
      </div>
    </section>
  );
}

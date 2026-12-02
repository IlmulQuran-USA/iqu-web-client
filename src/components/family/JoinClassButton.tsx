"use client";

import { CircleAlert, Info } from "lucide-react";
import { useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { joinClass, type JoinResult } from "@/app/actions/join";
import { Button } from "@/components/ui/Button";
import { joinState, type JoinState } from "@/lib/family/join";

/*
 * JoinClassButton (spec §7D.3; plan §4.2, §4.3), for the adult learner and
 * for a parent joining a child's class. Its state follows the clock without
 * a refresh (spec §7D.1: live screens re-render): it looks again every
 * 15 seconds.
 *
 *   disabled  outlined and greyed (secondary, disabled), with the time Join opens beside it
 *   armed     10 minutes before: filled, "Join class"
 *   live      in progress (until 30 minutes after the end): filled, a
 *             pulsing dot (still under reduced motion), "Join now — in progress"
 *   ended     replaced by what the page passes (the class summary)
 *
 * The meeting link is not in the page: the press asks the server, which
 * checks the class is the person's own and inside its window. On the preview
 * the answer is "this step is being set up" and nothing opens.
 */

const STEP = 15_000;
const subscribe = (tick: () => void) => {
  const t = setInterval(tick, STEP);
  return () => clearInterval(t);
};

export function JoinClassButton({
  sessionId,
  startsAt,
  minutes,
  opensText,
  serverNow,
  forced = null,
  ended = null,
  who = "your",
  setupNote,
}: {
  sessionId: string;
  startsAt: string;
  minutes: number;
  /** "6:50 PM ET": when Join opens, in the person's zone (formatted on the server). */
  opensText: string;
  /** The server's clock when the page was made, so the first paint matches. */
  serverNow: number;
  /** The preview's ?join= state (mock data only). */
  forced?: JoinState | null;
  ended?: ReactNode;
  /** "your" (the learner), or a child's name with its possessive ("Yusuf’s"). */
  who?: string;
  /** The "being set up" note in other words (the teacher portal's short, plain sentences). */
  setupNote?: string;
}) {
  const bucket = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / STEP),
    () => Math.floor(serverNow / STEP),
  );
  const state: JoinState = forced ?? joinState(startsAt, minutes, bucket * STEP);
  const [result, setResult] = useState<JoinResult | null>(null);
  const [pending, start] = useTransition();
  const note = useRef<HTMLDivElement>(null);

  function join() {
    if (pending) return;
    setResult(null);
    start(async () => {
      const r = await joinClass(sessionId, forced);
      if (r.status === "open") {
        window.location.assign(r.url);
        return;
      }
      setResult(r);
      requestAnimationFrame(() => note.current?.focus());
    });
  }

  if (state === "ended") return <>{ended}</>;

  return (
    <div className="space-y-3">
      {state === "disabled" ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Button variant="secondary" disabled>
            Join class
          </Button>
          <span className="text-ui text-ink-muted">Opens at {opensText}</span>
        </div>
      ) : (
        <Button
          variant="primary"
          onClick={join}
          loading={pending}
          loadingLabel="Opening the class"
          iconStart={
            state === "live" ? (
              <span aria-hidden="true" className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-pill bg-paper opacity-75 motion-reduce:hidden" />
                <span className="relative inline-flex size-2.5 rounded-pill bg-paper" />
              </span>
            ) : undefined
          }
        >
          {state === "live" ? "Join now — in progress" : "Join class"}
        </Button>
      )}
      <div ref={note} tabIndex={-1} className="outline-none">
        {result?.status === "setup" ? (
          <p className="flex max-w-measure items-start gap-2 rounded-card bg-info-tint px-4 py-3 text-ui text-ink">
            <Info aria-hidden="true" strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-info" />
            <span>{setupNote ?? `This step is being set up. On the live site, Join opens ${who} class in Zoom. Nothing was opened, and the class is not affected.`}</span>
          </p>
        ) : result?.status === "error" ? (
          <p className="flex max-w-measure items-start gap-2 text-ui text-danger">
            <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-0.5 size-4 shrink-0" />
            <span>{result.message}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

"use client";

import { useActionState, useEffect, useState } from "react";
import { resendVerification, type ResendState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { Alert } from "./Alert";

/*
 * Resend on /signup/verify (plan §4.1: "Resend with a 60 s cooldown"; W-AUTH-04 "Resend in 0:42"). The link was
 * just sent when the page opens, so the cooldown starts then. The button keeps its width; the remaining time is
 * beside it, not announced every second (only "You can send it again now" is). It is a wait, not a deadline.
 */

export const RESEND_COOLDOWN_S = 60;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function VerifyResend({ email }: { email: string }) {
  const [state, action, pending] = useActionState<ResendState, FormData>(resendVerification, { status: "idle" });
  const [left, setLeft] = useState(RESEND_COOLDOWN_S);
  // A resend starts the wait again at once (state adjusted during render, not in the effect).
  const [seenAt, setSeenAt] = useState(state.at);
  if (state.at !== seenAt) {
    setSeenAt(state.at);
    setLeft(RESEND_COOLDOWN_S);
  }

  // The clock runs on the client only, from when the page opened (or the last resend).
  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      const l = Math.max(0, RESEND_COOLDOWN_S - Math.floor((Date.now() - start) / 1000));
      setLeft(l);
      if (l === 0) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.at]);

  const waiting = left > 0;

  return (
    <div className="space-y-4">
      {state.status === "setup" ? (
        <div role="status">
          <Alert tone="info" title="Sending emails is being set up.">
            Nothing was sent. Our team will send you an invitation instead.
          </Alert>
        </div>
      ) : null}
      {state.status === "error" ? (
        <div role="alert">
          <Alert tone="danger" title={state.message ?? "We couldn’t send it."} />
        </div>
      ) : null}
      <form action={action} className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <input type="hidden" name="email" value={email} />
        <Button type="submit" variant="secondary" disabled={waiting} loading={pending} loadingLabel="Sending">
          Send the link again
        </Button>
        {/* The ticking time is outside the live region; only "now" is announced. */}
        {waiting ? <p className="text-ui text-ink-muted tabular-nums">You can send it again in {clock(left)}</p> : null}
        <p aria-live="polite" className="text-ui text-ink-muted empty:hidden">
          {waiting ? "" : "You can send it again now."}
        </p>
      </form>
    </div>
  );
}

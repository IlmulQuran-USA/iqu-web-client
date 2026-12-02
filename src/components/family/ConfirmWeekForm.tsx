"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { confirmWeek, type FamilyActionState } from "@/app/actions/family";
import { Button } from "@/components/ui/Button";
import { ErrorSummary, Saved, TextArea } from "./fields";

/*
 * The Friday answer (plan §4.3 /p/confirm/[week]): "Yes, that's right" is
 * the one filled button; "Something's wrong" opens a short note (required,
 * so our team knows what to check) on the same page, no modal.
 */

export function ConfirmWeekForm({ week, token }: { week: string; token: string | null }) {
  const [state, run, pending] = useActionState<FamilyActionState, FormData>(confirmWeek, { status: "idle" });
  const [wrong, setWrong] = useState(false);
  const opened = useRef(false);
  // "Something’s wrong" swaps the buttons for the note: focus goes to the note (and back to the first button on Back).
  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      return;
    }
    document.getElementById(wrong ? "f-comment" : "f-confirm-yes")?.focus();
  }, [wrong]);
  const [local, setLocal] = useState<{ fields?: Record<string, string>; at?: number }>({});

  if (state.status === "ok") return <Saved>{state.message}</Saved>;

  function submit(answer: "yes" | "no", form: HTMLFormElement) {
    if (pending) return;
    const data = new FormData(form);
    data.set("answer", answer);
    if (answer === "no" && String(data.get("comment") ?? "").trim().length < 3) {
      setLocal({ fields: { comment: "Tell us briefly what was wrong, so our team can check." }, at: Date.now() });
      return;
    }
    setLocal({});
    startTransition(() => run(data));
  }
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(wrong ? "no" : "yes", event.currentTarget);
  }

  const summary = (local.at ?? 0) > (state.at ?? 0) ? { fields: local.fields, message: undefined, at: local.at } : state.status === "error" ? { fields: state.fields, message: state.message, at: state.at } : null;

  return (
    <form action={run} onSubmit={onSubmit} noValidate className="space-y-5">
      <input type="hidden" name="week" value={week} />
      {token ? <input type="hidden" name="t" value={token} /> : null}
      {summary ? <ErrorSummary fields={summary.fields} message={summary.message} at={summary.at} /> : null}
      {wrong ? (
        <>
          <input type="hidden" name="answer" value="no" />
          <TextArea id="f-comment" name="comment" label="What was wrong?" rows={4} maxLength={1000} hint="For example: “Maryam’s class on Tuesday was cut short.” Our team checks it and replies." error={summary?.fields?.comment} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" loading={pending} loadingLabel="Sending">
              Send to our team
            </Button>
            <Button variant="ghost" onClick={() => setWrong(false)}>
              Back
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-3">
          <input type="hidden" name="answer" value="yes" />
          <Button id="f-confirm-yes" type="submit" loading={pending} loadingLabel="Sending">
            Yes, that’s right
          </Button>
          <Button variant="secondary" onClick={() => setWrong(true)}>
            Something’s wrong
          </Button>
        </div>
      )}
    </form>
  );
}

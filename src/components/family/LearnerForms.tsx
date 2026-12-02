"use client";

import { useEffect, useRef } from "react";
import { requestReschedule, sendFeedback, submitChildHomework, submitHomework } from "@/app/actions/family";
import { Button } from "@/components/ui/Button";
import { Attach } from "./Attach";
import { ErrorSummary, Saved, Select, TextArea } from "./fields";
import { useSubmit } from "./MessageForms";

/*
 * The adult learner's own forms (portal Batch 4): hand in homework, send
 * feedback to our team, ask to move a class. Each is checked on blur and
 * again on the server, with an error summary that links to the field; the
 * button keeps its width with a spinner while sending, and a second press
 * does nothing. Files: name, size and type only (src/components/family/Attach.tsx).
 */

const longText = (max: number) => (v: string) => (v.trim().length > max ? `Keep it under ${max.toLocaleString("en-US")} characters.` : undefined);

/**
 * One homework item's answer: text, a file (a photo of written work, or a recording), or both. An adult
 * learner hands in her own; with `child`, a parent hands it in for that child (/p/children/[id]; owner,
 * 2 Dec 2026), through the parent's action, which checks the child is theirs.
 */
export function HomeworkForm({ homeworkId, title, preview, child }: { homeworkId: string; title: string; preview: boolean; child?: { id: string; firstName: string } }) {
  const { state, run, pending, onSubmit, summary } = useSubmit(child ? submitChildHomework : submitHomework);
  const errors = summary?.fields ?? {};
  return (
    <form action={run} onSubmit={onSubmit} noValidate className="space-y-4" aria-label={child ? `Hand in for ${child.firstName}: ${title}` : `Hand in: ${title}`}>
      <input type="hidden" name="homeworkId" value={homeworkId} />
      {child ? <input type="hidden" name="studentId" value={child.id} /> : null}
      {summary ? <ErrorSummary fields={summary.fields} message={"message" in summary ? summary.message : undefined} at={summary.at} /> : null}
      {state.status === "ok" ? (
        <div aria-live="polite">
          <Saved>{state.message}</Saved>
        </div>
      ) : (
        <>
          <TextArea
            id="f-text"
            name="text"
            label={child ? `${child.firstName}’s answer` : "Your answer"}
            optional
            rows={6}
            maxLength={2000}
            hint={child ? `Write ${child.firstName}’s answer, attach a photo or a recording, or both.` : "Write your answer, attach a photo or a recording, or both."}
            validate={longText(2000)}
            error={errors.text}
          />
          <Attach id="f-file" preview={preview} error={errors.file} label="Attach a photo or recording" />
          {/* On the child's page Join is the one filled button (CLAUDE.md §4), so the parent's is outlined. */}
          <Button type="submit" variant={child ? "secondary" : "primary"} loading={pending} loadingLabel="Handing in">
            Hand it in
          </Button>
        </>
      )}
    </form>
  );
}

export function FeedbackForm({ preview }: { preview: boolean }) {
  const { state, run, pending, onSubmit, summary } = useSubmit(sendFeedback);
  const ref = useRef<HTMLFormElement>(null);
  const errors = summary?.fields ?? {};
  useEffect(() => {
    if (state.status === "ok") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={run} onSubmit={onSubmit} noValidate className="space-y-5">
      {summary ? <ErrorSummary fields={summary.fields} message={"message" in summary ? summary.message : undefined} at={summary.at} /> : null}
      <TextArea
        id="f-text"
        name="text"
        label="Your feedback"
        rows={7}
        maxLength={2000}
        hint="What is working, what could be better, an idea. Our team reads every message."
        validate={longText(2000)}
        error={errors.text}
        data-required="Write your feedback."
      />
      <Attach id="f-file" preview={preview} error={errors.file} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending} loadingLabel="Sending">
          Send feedback
        </Button>
        <div aria-live="polite">{state.status === "ok" ? <Saved>{state.message}</Saved> : null}</div>
      </div>
    </form>
  );
}

/** Which class, the times that suit her and a note: sent to our team as a message, which opens on success. */
export function RescheduleForm({ classes, chosen }: { classes: { id: string; label: string }[]; chosen?: string }) {
  const { run, pending, onSubmit, summary } = useSubmit(requestReschedule);
  const errors = summary?.fields ?? {};
  return (
    <form action={run} onSubmit={onSubmit} noValidate className="space-y-5">
      {summary ? <ErrorSummary fields={summary.fields} message={"message" in summary ? summary.message : undefined} at={summary.at} /> : null}
      <Select id="f-sessionId" name="sessionId" label="Which class" defaultValue={chosen ?? classes[0]?.id ?? ""} error={errors.sessionId} required data-required="Choose one of your upcoming classes.">
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </Select>
      <TextArea
        id="f-preferred"
        name="preferred"
        label="Days and times that suit you"
        rows={3}
        maxLength={600}
        hint="For example: Thursday after 7 PM, or Saturday morning. We use your time zone."
        validate={longText(600)}
        error={errors.preferred}
        data-required="Tell us which days and times suit you."
      />
      <TextArea id="f-note" name="note" label="Anything else" optional rows={3} maxLength={1200} validate={longText(1200)} error={errors.note} />
      <Button type="submit" loading={pending} loadingLabel="Sending">
        Send request
      </Button>
    </form>
  );
}

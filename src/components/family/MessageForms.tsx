"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { sendMessage, sendReply, type FamilyActionState } from "@/app/actions/family";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Attach } from "./Attach";
import { ErrorSummary, Saved, Select, TextArea } from "./fields";

/*
 * Messages to our team (owner answer 7: there is no teacher inbox; the team
 * answers and passes on what the teacher needs). The new message opens its
 * conversation on success; a reply stays on the page and clears its box.
 * The button keeps its width with a spinner while sending; a second press
 * does nothing.
 */

const textRule = (v: string) => (v.trim().length > 2000 ? "Keep your message under 2,000 characters." : undefined);
const subjectRule = (v: string) => (v.trim().length > 120 ? "Keep the subject under 120 characters." : undefined);

export function useSubmit(action: (prev: FamilyActionState, form: FormData) => Promise<FamilyActionState>) {
  const [state, run, pending] = useActionState<FamilyActionState, FormData>(action, { status: "idle" });
  const [local, setLocal] = useState<{ fields?: Record<string, string>; at?: number }>({});
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    // Required fields are checked here first (each field shows its own message on submit too).
    const missing: Record<string, string> = {};
    for (const el of Array.from(form.elements) as HTMLInputElement[]) {
      if (el.required && !el.value.trim() && el.name) missing[el.name] = el.dataset.required ?? "Please fill this in.";
    }
    if (Object.keys(missing).length) {
      setLocal({ fields: missing, at: Date.now() });
      return;
    }
    setLocal({});
    const data = new FormData(form);
    startTransition(() => run(data));
  }
  const summary = (local.at ?? 0) > (state.at ?? 0) ? { fields: local.fields, at: local.at } : state.status === "error" ? { fields: state.fields, message: state.message, at: state.at } : null;
  return { state, run, pending, onSubmit, summary };
}

export function MessageForm({
  kids,
  child,
  subject,
  text,
  area = "p",
  preview,
}: {
  kids: { id: string; firstName: string }[];
  child?: string;
  subject?: string;
  text?: string;
  area?: "p" | "s";
  preview: boolean;
}) {
  const { state, run, pending, onSubmit, summary } = useSubmit(sendMessage);
  const errors = summary?.fields ?? {};
  return (
    <form action={run} onSubmit={onSubmit} noValidate className="space-y-5">
      <input type="hidden" name="area" value={area} />
      {summary ? <ErrorSummary fields={summary.fields} message={"message" in summary ? summary.message : undefined} at={summary.at} /> : null}
      {kids.length ? (
        <Select id="f-studentId" name="studentId" label="About" defaultValue={child ?? ""} optional error={errors.studentId}>
          <option value="">The whole family</option>
          {kids.map((k) => (
            <option key={k.id} value={k.id}>
              {k.firstName}
            </option>
          ))}
        </Select>
      ) : null}
      <TextField id="f-subject" name="subject" label="Subject" defaultValue={subject} maxLength={120} autoComplete="off" validate={subjectRule} error={errors.subject} data-required="Give your message a short subject." />
      <TextArea id="f-text" name="text" label="Your message" defaultValue={text} rows={6} maxLength={2000} hint="Our team replies within 2 working days. For anything urgent, call or WhatsApp us (the numbers are on the Help page)." validate={textRule} error={errors.text} data-required="Write your message." />
      <Attach id="f-file" preview={preview} error={errors.file} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending} loadingLabel="Sending">
          Send message
        </Button>
        <div aria-live="polite">{state.status === "ok" ? <Saved>{state.message}</Saved> : null}</div>
      </div>
    </form>
  );
}

export function ReplyForm({ threadId, area = "p", preview }: { threadId: string; area?: "p" | "s"; preview: boolean }) {
  const { state, run, pending, onSubmit, summary } = useSubmit(sendReply);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "ok") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={run} onSubmit={onSubmit} noValidate className="space-y-4">
      <input type="hidden" name="threadId" value={threadId} />
      <input type="hidden" name="area" value={area} />
      {summary ? <ErrorSummary fields={summary.fields} message={"message" in summary ? summary.message : undefined} at={summary.at} /> : null}
      <TextArea id="f-text" name="text" label="Your reply" rows={4} maxLength={2000} validate={textRule} error={summary?.fields?.text} data-required="Write your reply." />
      <Attach id="f-file" preview={preview} error={summary?.fields?.file} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending} loadingLabel="Sending">
          Send reply
        </Button>
        <div aria-live="polite">{state.status === "ok" ? <Saved>{state.message}</Saved> : null}</div>
      </div>
    </form>
  );
}

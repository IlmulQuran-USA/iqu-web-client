"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { adminAction, type AdminActionState } from "@/app/actions/admin";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/*
 * Every admin write goes through this form (portal Batch 2): hidden fields
 * name the op, the visible fields carry its values, and the answer shows
 * inline under the form (never a toast), announced politely. The button keeps
 * its width and shows a spinner while saving; a second click does nothing.
 * Without JavaScript the form still posts to the same server action.
 */

export type Hidden = Record<string, string | string[] | number | boolean | null | undefined>;

export function ActionForm({
  hidden,
  children,
  submit,
  variant = "secondary",
  done,
  className,
  onDone,
  inline = false,
  disabled = false,
}: {
  hidden: Hidden;
  children?: ReactNode;
  submit: string;
  variant?: "primary" | "secondary" | "danger" | "ghost" | "tonal";
  /** The success message. */
  done?: string;
  className?: string;
  onDone?: () => void;
  /** Fields and button on one line. */
  inline?: boolean;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(adminAction, { status: "idle" });
  const message = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (state.status === "ok") onDone?.();
  }, [state, onDone]);

  // Submit through a transition: React would otherwise reset the form (and its controlled fields) after the action.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form action={action} onSubmit={onSubmit} className={cn(inline ? "flex flex-wrap items-end gap-3" : "space-y-3", className)}>
      {Object.entries({ ...hidden, ...(done ? { done } : {}) }).flatMap(([name, value]) =>
        value === undefined || value === null ? [] : (Array.isArray(value) ? value : [value]).map((v, i) => <input key={`${name}-${i}`} type="hidden" name={name} value={String(v)} />),
      )}
      {children}
      <div className={cn(inline ? "" : "flex flex-wrap items-center gap-3")}>
        <Button type="submit" variant={variant} loading={pending} loadingLabel="Saving" aria-disabled={disabled || undefined}>
          {submit}
        </Button>
      </div>
      <div aria-live="polite" className={inline ? "basis-full" : undefined}>
        {state.status === "error" ? (
          <p ref={message} className="flex items-start gap-1.5 text-ui text-danger">
            <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
            {state.message}
          </p>
        ) : state.status === "ok" ? (
          <p ref={message} className="flex items-start gap-1.5 text-ui text-success">
            <CircleCheck aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

/** A labelled field for admin forms: visible label, optional hint, the control as children. */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1 text-ui font-medium text-ink", className)}>
      {label}
      {hint ? <span className="font-normal text-ink-muted">{hint}</span> : null}
      {children}
    </label>
  );
}

export const inputClass = "min-h-11 w-full rounded-input border border-field-border bg-paper px-3 py-2 text-body font-normal text-ink hov:border-ink";

/** The reason every money action needs (owner rule): a code from a list, with words required for "Other". */
export function ReasonFields({ codes, label = "Reason", required = true }: { codes?: readonly string[]; label?: string; required?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {codes ? (
        <Field label={label}>
          <select name="reasonCode" required={required} defaultValue="" className={inputClass}>
            <option value="" disabled>
              Choose a reason
            </option>
            {codes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label={codes ? "Details" : label} hint={codes ? "Required for Other; up to 300 characters" : "Logged with the change; up to 300 characters"}>
        <input name="reason" maxLength={300} required={required && !codes} className={inputClass} />
      </Field>
    </div>
  );
}

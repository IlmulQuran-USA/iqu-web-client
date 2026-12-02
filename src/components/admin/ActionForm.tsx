"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { cloneElement, createContext, isValidElement, startTransition, useActionState, useContext, useEffect, useId, useRef, useState, type FocusEvent, type FormEvent, type ReactNode } from "react";
import { adminAction, type AdminActionState } from "@/app/actions/admin";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/*
 * Every admin write goes through this form (portal Batch 2): hidden fields
 * name the op, the visible fields carry its values, and the answer shows
 * inline under the form (never a toast), announced politely. The button keeps
 * its width and shows a spinner while saving; a second click does nothing.
 * Fields are checked when left and again on submit (CLAUDE.md §4): a summary
 * with a link to each field, focused, and the message under the field.
 * Without JavaScript the form still posts to the same server action.
 */

export type Hidden = Record<string, string | string[] | number | boolean | null | undefined>;

/** Field name → message, from the checks in the browser (validated on blur and on submit, never on keystroke). */
const FieldErrors = createContext<Record<string, string>>({});

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const isControl = (el: Element | null): el is Control => !!el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
const checked = (el: Control) => !!el.name && !el.disabled && !["hidden", "submit", "button", "reset"].includes(el.type) && !el.closest("fieldset:disabled");
const labelOf = (el: Control) => (el.closest("label")?.querySelector("[data-field-label]")?.textContent ?? el.getAttribute("aria-label") ?? el.name).trim();

/** The message for one control, in plain words, from the browser's own constraint checks. */
function problemOf(el: Control): string | null {
  const v = el.validity;
  if (v.valid) return null;
  const label = labelOf(el);
  if (v.valueMissing) return el.tagName === "SELECT" || el.type === "radio" || el.type === "checkbox" ? `Choose ${label}.` : `${label} is required.`;
  if (v.typeMismatch) return el.type === "email" ? "Enter an email address like name@example.com." : `Check ${label}.`;
  if (v.rangeUnderflow) return `${label}: at least ${(el as HTMLInputElement).min}.`;
  if (v.rangeOverflow) return `${label}: at most ${(el as HTMLInputElement).max}.`;
  if (v.tooLong) return `${label}: up to ${(el as HTMLInputElement).maxLength} characters.`;
  if (v.patternMismatch && el.title) return el.title;
  return `Check ${label}.`;
}

export function ActionForm({
  hidden,
  children,
  submit,
  variant = "secondary",
  done,
  className,
  onDone,
  onCancel,
  resetOnDone = false,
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
  /** Called with the success message once saved. */
  onDone?: (message: string) => void;
  /** Shows a Cancel button (dialogs). */
  onCancel?: () => void;
  /** Empty the fields after a save (a reply, so it is not sent twice). */
  resetOnDone?: boolean;
  /** Fields and button on one line. */
  inline?: boolean;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(adminAction, { status: "idle" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<{ id: string; label: string; message: string }[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const summaryId = useId();

  useEffect(() => {
    if (state.status === "ok") {
      if (resetOnDone) form.current?.reset();
      onDone?.(state.message ?? "Saved.");
    }
    // A refusal from the server: move focus to it, so it is read and can't be missed.
    if (state.status === "error") message.current?.focus();
  }, [state, onDone, resetOnDone]);

  useEffect(() => {
    if (summary.length) summaryRef.current?.focus();
  }, [summary]);

  // Validate a field when it is left (never on keystroke).
  function onBlur(event: FocusEvent<HTMLFormElement>) {
    const el = event.target as Element;
    if (!isControl(el) || !checked(el)) return;
    const problem = problemOf(el);
    if (!problem) return;
    setErrors((prev) => (prev[el.name] === problem ? prev : { ...prev, [el.name]: problem }));
  }

  // Only changing a value takes its error away (and its line in the summary). An error that
  // vanished on blur would move the buttons while they are being pressed: the press, which
  // blurred the field, would land on nothing and the form would not be sent.
  function onInput(event: FormEvent<HTMLFormElement>) {
    const el = event.target as Element;
    if (!isControl(el)) return;
    setErrors((prev) => {
      if (!(el.name in prev)) return prev;
      const next = { ...prev };
      delete next[el.name];
      return next;
    });
    setSummary((prev) => (prev.some((p) => p.id === el.id) ? prev.filter((p) => p.id !== el.id) : prev));
  }

  // Submit through a transition: React would otherwise reset the form (and its controlled fields) after the action.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    const found: Record<string, string> = {};
    const list: { id: string; label: string; message: string }[] = [];
    for (const el of Array.from(event.currentTarget.elements)) {
      if (!isControl(el) || !checked(el) || found[el.name]) continue;
      const problem = problemOf(el);
      if (!problem) continue;
      found[el.name] = problem;
      if (!el.id) el.id = `${summaryId}-${el.name}`;
      list.push({ id: el.id, label: labelOf(el), message: problem });
    }
    setErrors(found);
    setSummary(list);
    if (list.length) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <FieldErrors.Provider value={errors}>
      <form ref={form} action={action} onSubmit={onSubmit} onBlur={onBlur} onInput={onInput} noValidate className={cn(inline ? "flex flex-wrap items-end gap-3" : "space-y-3", className)}>
        {summary.length ? (
          <div ref={summaryRef} tabIndex={-1} role="alert" aria-labelledby={`${summaryId}-title`} className="basis-full rounded-card bg-danger-tint px-4 py-3 text-ui text-danger">
            <p id={`${summaryId}-title`} className="font-medium">
              {summary.length === 1 ? "Check one field:" : `Check ${summary.length} fields:`}
            </p>
            <ul className="mt-1">
              {summary.map((p) => (
                <li key={p.id}>
                  <a
                    href={`#${p.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      document.getElementById(p.id)?.focus();
                    }}
                    className="inline-flex min-h-11 items-center underline underline-offset-2"
                  >
                    {p.message}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {Object.entries({ ...hidden, ...(done ? { done } : {}) }).flatMap(([name, value]) =>
          value === undefined || value === null ? [] : (Array.isArray(value) ? value : [value]).map((v, i) => <input key={`${name}-${i}`} type="hidden" name={name} value={String(v)} />),
        )}
        {children}
        <div className={cn("flex flex-wrap items-center gap-3", inline && "contents")}>
          <Button type="submit" variant={variant} loading={pending} loadingLabel="Saving" aria-disabled={disabled || undefined} className={disabled ? "cursor-not-allowed opacity-60" : undefined}>
            {submit}
          </Button>
          {onCancel ? (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
        </div>
        <div aria-live="polite" className={inline ? "basis-full" : undefined}>
          {state.status === "error" ? (
            <p ref={message} tabIndex={-1} className="flex items-start gap-1.5 text-ui text-danger">
              <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
              {state.message}
            </p>
          ) : state.status === "ok" ? (
            <p className="flex items-start gap-1.5 text-ui text-success">
              <CircleCheck aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
              {state.message}
            </p>
          ) : null}
        </div>
      </form>
    </FieldErrors.Provider>
  );
}

/**
 * A labelled field for admin forms: visible label, optional hint, the control
 * as children. A single control gets its id, its hint and its error message
 * (aria-invalid, aria-describedby) from here; the message shows under it.
 */
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  const errors = useContext(FieldErrors);
  const id = useId();
  const child = isValidElement<{ name?: string; id?: string; "aria-describedby"?: string }>(children) ? children : null;
  const error = child?.props.name ? errors[child.props.name] : undefined;
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null, child?.props["aria-describedby"] ?? null].filter(Boolean).join(" ") || undefined;
  const control = child ? cloneElement(child, { id: child.props.id ?? id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy } as Record<string, unknown>) : children;
  return (
    <label className={cn("flex flex-col gap-1 text-ui font-medium text-ink", className)}>
      <span data-field-label>{label}</span>
      {hint ? (
        <span id={`${id}-hint`} className="font-normal text-ink-muted">
          {hint}
        </span>
      ) : null}
      {control}
      {error ? (
        <span id={`${id}-error`} className="flex items-start gap-1.5 font-normal text-danger">
          <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
          {error}
        </span>
      ) : null}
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

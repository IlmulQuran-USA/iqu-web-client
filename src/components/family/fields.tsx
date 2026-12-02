"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef, type FocusEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/*
 * Family form fields (portal Batch 3), the same behaviour as the shared
 * TextField (src/components/ui/TextField.tsx): a visible label, validation
 * on blur and on submit, never on keystroke; the error beside the field,
 * announced, and linked with aria-describedby; 16 px text so phones do not
 * zoom. Leaving an empty field is not an error on blur; submit checks it.
 */

type Validate = (value: string) => string | undefined;

function useFieldError(validate: Validate | undefined, serverError: string | undefined) {
  const [blurError, setBlurError] = useState<string | undefined>(undefined);
  const [server, setServer] = useState({ message: serverError, dismissed: false });
  if (server.message !== serverError) setServer({ message: serverError, dismissed: false });
  const ref = useRef<HTMLTextAreaElement & HTMLSelectElement>(null);
  useEffect(() => {
    const el = ref.current;
    const form = el?.form;
    if (!el || !form || !validate) return;
    const onSubmit = () => setBlurError(validate(el.value));
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [validate]);
  const visibleServer = serverError && !server.dismissed ? serverError : undefined;
  const message = blurError ?? visibleServer;
  // Leaving a field may add an error; only changing the value takes one away. An error that
  // vanished on blur would move the buttons below it while they are being pressed (the press,
  // which blurred the field, then lands on nothing and the form is not sent).
  function onBlur(event: FocusEvent<HTMLTextAreaElement | HTMLSelectElement>) {
    const value = event.currentTarget.value;
    const result = value.trim() ? validate?.(value) : undefined;
    if (result) setBlurError(result);
  }
  function onInput() {
    if (blurError) setBlurError(undefined);
    if (visibleServer) setServer({ message: serverError, dismissed: true });
  }
  return { ref, message, onBlur, onInput };
}

function Shell({ id, label, hint, optional, message, children }: { id: string; label: string; hint?: ReactNode; optional?: boolean; message?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="text-ui font-medium text-ink">
        {label}
        {optional ? <span className="font-normal text-ink-muted"> (optional)</span> : null}
      </label>
      {hint ? (
        <p id={`${id}-hint`} className="mt-1 max-w-measure text-ui text-ink-muted">
          {hint}
        </p>
      ) : null}
      {children}
      <div aria-live="polite">
        {message ? (
          <p id={`${id}-error`} className="mt-2 flex items-start gap-1.5 text-ui text-danger">
            <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
            <span>{message}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

const control = (invalid: boolean) =>
  cn(
    "mt-2 w-full rounded-input bg-paper text-body text-ink placeholder:text-ink-muted transition-[border-color] duration-(--duration-micro) ease-riwaq",
    invalid ? "border-2 border-danger px-2.75 py-2.25" : "border border-field-border px-3 py-2.5 hov:border-ink",
  );

const describedBy = (id: string, hint: unknown, invalid: boolean) => [hint ? `${id}-hint` : null, invalid ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

export function TextArea({
  id,
  label,
  hint,
  optional,
  error,
  validate,
  ...rest
}: Omit<ComponentPropsWithoutRef<"textarea">, "id"> & { id: string; name: string; label: string; hint?: ReactNode; optional?: boolean; error?: string; validate?: Validate }) {
  const { ref, message, onBlur, onInput } = useFieldError(validate, error);
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} message={message}>
      <textarea {...rest} ref={ref} id={id} required={!optional} aria-invalid={message ? true : undefined} aria-describedby={describedBy(id, hint, !!message)} onBlur={onBlur} onInput={onInput} className={cn(control(!!message), "min-h-32")} />
    </Shell>
  );
}

export function Select({
  id,
  label,
  hint,
  optional,
  error,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<"select">, "id"> & { id: string; name: string; label: string; hint?: ReactNode; optional?: boolean; error?: string }) {
  const { ref, message, onBlur, onInput } = useFieldError(undefined, error);
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} message={message}>
      <select {...rest} ref={ref} id={id} aria-invalid={message ? true : undefined} aria-describedby={describedBy(id, hint, !!message)} onBlur={onBlur} onInput={onInput} className={cn(control(!!message), "min-h-12")}>
        {children}
      </select>
    </Shell>
  );
}

/** After a refused submit: what to fix, each linked to its field (CLAUDE.md §4). Takes focus so screen readers hear it. */
export function ErrorSummary({ fields, message, at }: { fields?: Record<string, string>; message?: string; at?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (at) ref.current?.focus();
  }, [at]);
  const list = Object.entries(fields ?? {});
  if (!message && !list.length) return null;
  return (
    <div ref={ref} tabIndex={-1} role="alert" aria-labelledby={titleId} className="rounded-card bg-danger-tint p-4 outline-none">
      <p id={titleId} className="flex items-start gap-2 text-ui font-medium text-ink">
        <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0 text-danger" />
        {list.length ? "Please check this and try again:" : message}
      </p>
      {list.length ? (
        <ul className="mt-1 pl-6 text-ui">
          {list.map(([name, text]) => (
            <li key={name}>
              <a
                href={`#f-${name}`}
                onClick={(e) => {
                  // A bare #anchor only scrolls: put the cursor in the field, with its label in view.
                  const field = document.getElementById(`f-${name}`);
                  if (!field) return;
                  e.preventDefault();
                  (document.querySelector(`label[for="f-${name}"]`) ?? field).scrollIntoView({ block: "start" });
                  field.focus({ preventScroll: true });
                }}
                className="inline-flex min-h-11 items-center text-link underline underline-offset-2"
              >
                {text}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function Saved({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-ui text-success">
      <CircleCheck aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
      {children}
    </p>
  );
}

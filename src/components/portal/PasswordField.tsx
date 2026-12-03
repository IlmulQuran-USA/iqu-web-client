"use client";

import { Check, CircleAlert, Eye, EyeOff, Minus } from "lucide-react";
import { useState } from "react";
import { PASSWORD_MAX, PASSWORD_RULES, passwordProblem, passwordStrength } from "@/lib/auth/password-rules";
import { cn } from "@/lib/cn";

/*
 * A new password (spec §7D.2: "password with live strength meter and stated rules"; plan §4.1). The rules are
 * stated before anyone types, and each one is ticked as it is met: that is guidance, not validation, so it may
 * update as she types. The error itself still waits for blur (or the submit). The meter is ink, never a status
 * colour; its words carry the meaning. Show/hide like the sign-in form.
 */

const control =
  "mt-2 min-h-12 w-full rounded-input bg-paper pr-14 text-body text-ink transition-[border-color] duration-(--duration-micro) ease-riwaq";
const okBorder = "border border-field-border px-3 py-2.5 hov:border-ink";
const badBorder = "border-2 border-danger px-2.75 py-2.25";

export function PasswordField({ id, name = "password", label, error }: { id: string; name?: string; label: string; error?: string }) {
  const [value, setValue] = useState("");
  const [shown, setShown] = useState(false);
  const [blurError, setBlurError] = useState<string | undefined>();
  const [touched, setTouched] = useState(false);
  // The server's message wins until she edits the field again.
  const [serverSeen, setServerSeen] = useState(error);
  if (error !== serverSeen) {
    setServerSeen(error);
    setBlurError(undefined);
  }
  const shownError = blurError ?? error;
  const strength = passwordStrength(value);

  return (
    <div>
      <label htmlFor={id} className="text-ui font-medium text-ink">
        {label}
      </label>
      <ul id={`${id}-rules`} aria-label="The password needs" className="mt-2 space-y-1">
        {PASSWORD_RULES.map((r) => {
          const met = r.test(value);
          return (
            <li key={r.id} className={cn("flex items-center gap-2 text-ui", met ? "text-ink" : "text-ink-muted")}>
              {met ? <Check aria-hidden="true" strokeWidth={2} className="size-4 shrink-0" /> : <Minus aria-hidden="true" strokeWidth={1.5} className="size-4 shrink-0" />}
              {r.label}
              <span className="sr-only">{met ? ": done" : ": not yet"}</span>
            </li>
          );
        })}
      </ul>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX}
          required
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setTouched(true);
          }}
          onBlur={() => touched && setBlurError(passwordProblem(value) ?? undefined)}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={cn(`${id}-rules`, `${id}-strength`, shownError && `${id}-error`)}
          className={cn(control, shownError ? badBorder : okBorder)}
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-pressed={shown}
          aria-controls={id}
          className="absolute top-2 right-0.5 inline-flex size-11 items-center justify-center rounded-button text-ink-muted transition-colors duration-(--duration-micro) ease-riwaq hov:text-ink"
        >
          {shown ? <EyeOff aria-hidden="true" strokeWidth={1.5} className="size-5" /> : <Eye aria-hidden="true" strokeWidth={1.5} className="size-5" />}
          <span className="sr-only">{shown ? "Hide password" : "Show password"}</span>
        </button>
      </div>
      <div id={`${id}-strength`} className="mt-2 flex items-center gap-3">
        <span aria-hidden="true" className="flex flex-1 gap-1">
          {[1, 2, 3].map((n) => (
            <span key={n} className={cn("h-1 flex-1 rounded-pill transition-colors duration-(--duration-micro) ease-riwaq", value && strength.score >= n ? "bg-ink" : "bg-rule")} />
          ))}
        </span>
        <span className="min-w-16 text-right text-ui-sm text-ink-muted">{value ? <>Strength: {strength.label}</> : <>&nbsp;</>}</span>
      </div>
      <div aria-live="polite">
        {shownError ? (
          <p id={`${id}-error`} className="mt-2 flex items-start gap-1.5 text-ui text-danger">
            <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
            <span>{shownError}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

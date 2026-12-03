"use client";

import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { signUp, type SignUpState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { Alert } from "./Alert";
import { PasswordField } from "./PasswordField";

/*
 * /signup (spec §7D.2; plan §4.1): an account for a family enrolled before the portal existed. Email, a password
 * with its rules and meter, phone, consent, and Create account (the one filled button). Fields are checked on blur,
 * never on keystroke; a refused submit gets a summary above the form with a link to each field, and it takes focus.
 * Preview: after the submit (never before; rule 5) "Account sign-up is being set up. Our team will send you an
 * invitation." Nothing is stored.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const control =
  "mt-2 min-h-12 w-full rounded-input bg-paper text-body text-ink placeholder:text-ink-muted transition-[border-color] duration-(--duration-micro) ease-riwaq";
const okBorder = "border border-field-border px-3 py-2.5 hov:border-ink";
const badBorder = "border-2 border-danger px-2.75 py-2.25";
const LABELS = { email: "Email", password: "Password", phone: "Phone or WhatsApp", consent: "Agreement" } as const;

function FieldError({ id, message }: { id: string; message?: string }) {
  return (
    <div aria-live="polite">
      {message ? (
        <p id={id} className="mt-2 flex items-start gap-1.5 text-ui text-danger">
          <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
          <span>{message}</span>
        </p>
      ) : null}
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState<SignUpState, FormData>(signUp, { status: "idle" });
  const [email, setEmail] = useState(state.email ?? "");
  const [phone, setPhone] = useState(state.phone ?? "");
  const [blur, setBlur] = useState<{ email?: string; phone?: string }>({});
  const alertRef = useRef<HTMLDivElement>(null);

  const server = state.status === "error" ? (state.fields ?? {}) : {};
  const err = (k: "email" | "phone") => (blur[k] !== undefined ? blur[k] || undefined : server[k]);
  const summary = Object.entries(server).filter(([, m]) => m) as [keyof typeof LABELS, string][];
  const message = state.status === "error" ? state.message : undefined;

  useEffect(() => {
    if (state.status === "error") alertRef.current?.focus();
  }, [state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    setBlur({});
    startTransition(() => action(data));
  }

  if (state.status === "setup") {
    return (
      <div className="space-y-6">
        <div role="status">
          <Alert tone="info" title="Account sign-up is being set up.">
            Our team will send you an invitation to {state.email}. Nothing was saved, and no email was sent from this page.
          </Alert>
        </div>
        <Link href="/login" className="inline-flex min-h-11 items-center text-body font-medium text-link underline underline-offset-2">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="space-y-6">
      {message || summary.length ? (
        <div ref={alertRef} tabIndex={-1} role="alert" className="rounded-card outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
          <Alert tone="danger" title={message ?? "Check the highlighted fields."}>
            {summary.length && !message ? (
              <ul>
                {summary.map(([field, text]) => (
                  <li key={field}>
                    <a href={`#signup-${field}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
                      {LABELS[field]}: {text}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </Alert>
        </div>
      ) : null}

      <div>
        <label htmlFor="signup-email" className="text-ui font-medium text-ink">
          Email
        </label>
        <p id="signup-email-hint" className="mt-1 text-ui text-ink-muted">
          The email you gave when you enrolled. You sign in with it.
        </p>
        <input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => email && setBlur((b) => ({ ...b, email: EMAIL.test(email.trim()) ? "" : "Enter your email address, like name@example.com." }))}
          aria-invalid={err("email") ? true : undefined}
          aria-describedby={cn("signup-email-hint", err("email") && "signup-email-error")}
          className={cn(control, err("email") ? badBorder : okBorder)}
          placeholder="you@example.com"
        />
        <FieldError id="signup-email-error" message={err("email")} />
      </div>

      <PasswordField id="signup-password" label="Password" error={server.password} />

      <div>
        <label htmlFor="signup-phone" className="text-ui font-medium text-ink">
          Phone or WhatsApp
        </label>
        <p id="signup-phone-hint" className="mt-1 text-ui text-ink-muted">
          With the country code. Our team uses it to reach you.
        </p>
        <input
          id="signup-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={40}
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          onBlur={() => phone && setBlur((b) => ({ ...b, phone: phone.replace(/\D/g, "").length >= 7 ? "" : "Enter a phone or WhatsApp number with its country code, like +1 (713) 555-0142." }))}
          aria-invalid={err("phone") ? true : undefined}
          aria-describedby={cn("signup-phone-hint", err("phone") && "signup-phone-error")}
          className={cn(control, err("phone") ? badBorder : okBorder)}
          placeholder="+1 (713) 555-0142"
        />
        <FieldError id="signup-phone-error" message={err("phone")} />
      </div>

      <div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-body text-ink-body">
          <input
            id="signup-consent"
            type="checkbox"
            name="consent"
            aria-invalid={server.consent ? true : undefined}
            aria-describedby={server.consent ? "signup-consent-error" : undefined}
            className="mt-1 size-5 shrink-0 accent-(--primary)"
          />
          <span>I agree to the privacy policy and the terms of Ilm-Ul-Quran USA.</span>
        </label>
        <p className="flex flex-wrap gap-x-5 pl-8 text-ui">
          <Link href="/legal/privacy" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
            Privacy policy
          </Link>
          <Link href="/legal/terms" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
            Terms
          </Link>
        </p>
        <FieldError id="signup-consent-error" message={server.consent} />
      </div>

      <Button type="submit" variant="primary" fullWidth loading={pending} loadingLabel="Creating your account">
        Create account
      </Button>
      <p className="text-body text-ink-body">
        Already have an account?{" "}
        <Link href="/login" className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </form>
  );
}

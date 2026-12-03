"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { setNewPassword, type NewPasswordState } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { Alert } from "./Alert";
import { PasswordField } from "./PasswordField";

/*
 * The "set new" step of /reset-password (spec §7D.2; plan §4.1: "new password (same rules) → Password changed +
 * Sign in"). The same rules and meter as sign-up, then the password once more. Preview: after the submit, it says
 * the change is being set up and the password is unchanged; the link is then used.
 */

export function NewPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<NewPasswordState, FormData>(setNewPassword, { status: "idle" });
  const alertRef = useRef<HTMLDivElement>(null);
  const fields = state.status === "error" ? (state.fields ?? {}) : {};

  useEffect(() => {
    if (state.status === "error") alertRef.current?.focus();
  }, [state]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  if (state.status === "setup") {
    return (
      <div className="space-y-6">
        <div role="status">
          <Alert tone="info" title="Password reset is being set up.">
            Your password is unchanged, and this link has now been used. Sign in with your current password, or contact our team.
          </Alert>
        </div>
        <Link href="/login" className="inline-flex min-h-11 items-center text-body font-medium text-link underline underline-offset-2">
          Back to sign in
        </Link>
      </div>
    );
  }

  const summary = [fields.password && ["new-password", fields.password], fields.confirm && ["new-password-confirm", fields.confirm]].filter(Boolean) as [string, string][];

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="space-y-6">
      <input type="hidden" name="token" value={token} />
      {state.status === "error" ? (
        <div ref={alertRef} tabIndex={-1} role="alert" className="rounded-card outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2">
          <Alert tone="danger" title={state.message ?? "Check the highlighted fields."}>
            {summary.length && !state.message ? (
              <ul>
                {summary.map(([id, text]) => (
                  <li key={id}>
                    <a href={`#${id}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
                      {text}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </Alert>
        </div>
      ) : null}
      <PasswordField id="new-password" label="New password" error={fields.password} />
      <div>
        <label htmlFor="new-password-confirm" className="text-ui font-medium text-ink">
          The new password again
        </label>
        <input
          id="new-password-confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          aria-invalid={fields.confirm ? true : undefined}
          aria-describedby={fields.confirm ? "new-password-confirm-error" : undefined}
          className={cn(
            "mt-2 min-h-12 w-full rounded-input bg-paper text-body text-ink transition-[border-color] duration-(--duration-micro) ease-riwaq",
            fields.confirm ? "border-2 border-danger px-2.75 py-2.25" : "border border-field-border px-3 py-2.5 hov:border-ink",
          )}
        />
        <div aria-live="polite">{fields.confirm ? <p id="new-password-confirm-error" className="mt-2 text-ui text-danger">{fields.confirm}</p> : null}</div>
      </div>
      <Button type="submit" variant="primary" fullWidth loading={pending} loadingLabel="Saving">
        Save the new password
      </Button>
    </form>
  );
}

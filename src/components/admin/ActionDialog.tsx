"use client";

import { X } from "lucide-react";
import { useCallback, useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { ActionForm, type Hidden } from "./ActionForm";

/*
 * A confirm dialog for an admin action (spec §6.3 Dialog; CLAUDE.md §4: a
 * modal traps and restores focus, Escape closes). Native <dialog> with
 * showModal(): the page behind is inert, focus moves in and returns to the
 * trigger on close. Money actions put their reason fields inside. When the
 * signed-in admin may not do this (refunds and waivers for others than the two
 * billing admins), the trigger is shown disabled with the reason beside it,
 * never hidden.
 */

export function ActionDialog({
  trigger,
  title,
  description,
  hidden,
  children,
  submit,
  danger = false,
  disabledReason,
  triggerVariant = "secondary",
}: {
  trigger: string;
  title: string;
  description?: ReactNode;
  hidden: Hidden;
  children?: ReactNode;
  submit: string;
  danger?: boolean;
  /** When set, the action is not available to this admin: why. */
  disabledReason?: string;
  triggerVariant?: "primary" | "secondary" | "ghost" | "danger" | "tonal";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const reasonId = useId();
  const close = useCallback(() => ref.current?.close(), []);

  if (disabledReason) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Button variant={triggerVariant} aria-disabled="true" aria-describedby={reasonId} className="cursor-not-allowed opacity-60" onClick={(e) => e.preventDefault()}>
          {trigger}
        </Button>
        <span id={reasonId} className="text-ui text-ink-muted">
          {disabledReason}
        </span>
      </span>
    );
  }

  return (
    <>
      <Button variant={triggerVariant} onClick={() => ref.current?.showModal()}>
        {trigger}
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-card bg-paper p-0 text-ink shadow-card backdrop:bg-ink/40"
      >
        <div className="flex items-start justify-between gap-4 border-b border-rule px-5 py-4">
          <h2 id={titleId} className="font-display text-heading-md text-ink">
            {title}
          </h2>
          <button type="button" onClick={close} className="inline-flex size-11 shrink-0 items-center justify-center rounded-button text-ink-muted hov:bg-surface-2 hov:text-ink">
            <X aria-hidden="true" strokeWidth={1.5} className="size-5" />
            <span className="sr-only">Close</span>
          </button>
        </div>
        <div className="space-y-4 px-5 py-4">
          {description ? <div className="text-body text-ink-body">{description}</div> : null}
          <ActionForm hidden={hidden} submit={submit} variant={danger ? "danger" : "primary"} onDone={close}>
            {children}
          </ActionForm>
        </div>
      </dialog>
    </>
  );
}

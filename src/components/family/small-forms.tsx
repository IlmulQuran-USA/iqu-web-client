"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { markAllRead, markSeen, type FamilyActionState } from "@/app/actions/family";
import { Button } from "@/components/ui/Button";
import { ENROLL_MONTHLY_DRAFT_KEY, ENROLL_SEED_KEY, type SiblingSeed } from "@/lib/family/sibling";
import { Saved } from "./fields";

/* Two small family actions (portal Batch 3). */

export function MarkAllRead({ disabled, area = "p" }: { disabled: boolean; area?: "p" | "s" }) {
  const [state, run, pending] = useActionState<FamilyActionState, FormData>(markAllRead, { status: "idle" });
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="area" value={area} />
      <Button type="submit" variant="secondary" loading={pending} loadingLabel="Saving" aria-disabled={disabled || undefined} onClick={(e) => disabled && e.preventDefault()}>
        Mark all as read
      </Button>
      <div aria-live="polite">{state.status === "ok" ? <Saved>{state.message}</Saved> : null}</div>
    </form>
  );
}

/**
 * "Enroll another child": writes /enroll's own sibling seed (the guardian's
 * details only) on this device and opens /enroll, which fills them in and
 * asks only about the new child. If this device holds an unfinished
 * enrollment, the family chooses: continue it, or start the sibling's.
 * Nothing in /enroll changes (its first load stays within budget).
 */
export function EnrollSibling({ seed, label = "Enroll another child" }: { seed: SiblingSeed; label?: string }) {
  const [choice, setChoice] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  // The button is replaced by the choice: focus moves to it, so keyboard and screen-reader users are not lost.
  useEffect(() => {
    if (choice) group.current?.focus();
  }, [choice]);
  const router = useRouter();
  function go(fresh: boolean) {
    try {
      if (fresh) window.localStorage.removeItem(ENROLL_MONTHLY_DRAFT_KEY);
      window.localStorage.setItem(ENROLL_SEED_KEY, JSON.stringify(seed));
    } catch {
      // Storage off: /enroll simply starts empty.
    }
    router.push("/enroll");
  }
  function start() {
    let saved = false;
    try {
      saved = window.localStorage.getItem(ENROLL_MONTHLY_DRAFT_KEY) !== null;
    } catch {
      saved = false;
    }
    if (saved) setChoice(true);
    else go(false);
  }
  if (choice) {
    return (
      <div ref={group} tabIndex={-1} role="group" aria-label="An unfinished enrollment" className="space-y-3 rounded-card bg-surface-2 p-4">
        <p className="text-ui text-ink-body">This device has an enrollment you started earlier. Continue it, or start a new one for your child with your details filled in?</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => go(true)}>
            Start a new one
          </Button>
          <Button variant="ghost" onClick={() => router.push("/enroll")}>
            Continue the earlier one
          </Button>
        </div>
      </div>
    );
  }
  return (
    <Button variant="secondary" onClick={start}>
      {label}
    </Button>
  );
}

/** Marks the notices this page answers as read, once, after it shows (no visible output). */
export function MarkSeen({ ids, area = "p" }: { ids: string[]; area?: "p" | "s" }) {
  const key = ids.join(",");
  useEffect(() => {
    if (key) void markSeen(key.split(","), area);
  }, [key, area]);
  return null;
}

"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { adminAction, type AdminActionState } from "@/app/actions/admin";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/*
 * The inline status select of the live plugin's lists. Choosing a status
 * shows a Save button beside it; nothing is saved until it is pressed, so the
 * arrow keys (which fire "change" on a closed select in Chrome and Firefox on
 * Windows) never save, or log, several statuses in a row. A status that ends
 * something ("Cancelled") asks for a second, clearly labelled press. The
 * select never becomes disabled, so focus stays put while saving; the answer
 * is announced; after an error the chosen value stays with Save, to try again.
 */
export function AutoSubmitSelect({
  name,
  value,
  options,
  hidden,
  label,
  confirmValues = ["cancelled"],
}: {
  name: string;
  value: string;
  options: { value: string; label: string }[];
  hidden: Record<string, string>;
  label: string;
  /** Statuses that need the explicit "Yes, …" press. */
  confirmValues?: string[];
}) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(adminAction, { status: "idle" });
  const [saved, setSaved] = useState(value);
  const [current, setCurrent] = useState(value);
  const id = `${hidden.ref}-${name}`;
  const changed = current !== saved;
  const risky = changed && confirmValues.includes(current);
  const chosen = options.find((o) => o.value === current)?.label ?? current;

  // A save that went through becomes the saved value; a new value from the server (after a refresh) wins.
  // (State adjusted while rendering, not in an effect: https://react.dev/learn/you-might-not-need-an-effect)
  const [seen, setSeen] = useState<number | undefined>(undefined);
  if (state.status === "ok" && state.at !== seen) {
    setSeen(state.at);
    setSaved(current);
  }
  const [fromServer, setFromServer] = useState(value);
  if (value !== fromServer) {
    setFromServer(value);
    setSaved(value);
    setCurrent(value);
  }

  // Save and Undo go away once pressed: focus returns to the select instead of falling to the page.
  const select = useRef<HTMLSelectElement>(null);
  const lost = () => !document.activeElement || document.activeElement === document.body;
  useEffect(() => {
    if (state.status === "ok" && lost()) select.current?.focus();
  }, [state]);

  return (
    <form
      action={action}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending || !changed) return;
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-wrap items-center gap-2"
    >
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <select
        ref={select}
        id={id}
        name={name}
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        aria-invalid={state.status === "error" || undefined}
        className={cn("min-h-11 rounded-input border border-field-border bg-paper px-2 text-ui text-ink hov:border-ink", state.status === "error" && "border-danger")}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {changed ? (
        <>
          <Button type="submit" variant={risky ? "danger" : "secondary"} loading={pending} loadingLabel="Saving">
            {risky ? `Yes, mark ${chosen.toLowerCase()}` : "Save"}
          </Button>
          <Button variant="ghost" onClick={() => {
              setCurrent(saved);
              select.current?.focus();
            }} aria-disabled={pending || undefined}>
            Undo
          </Button>
        </>
      ) : (
        // Without JavaScript the select still posts with this button.
        <noscript>
          <button type="submit" className="min-h-11 rounded-button border border-ink-body px-3 text-ui">
            Save
          </button>
        </noscript>
      )}
      <span aria-live="polite" className="basis-full text-ui-xs empty:hidden">
        {state.status === "error" ? <span className="text-danger">{state.message}</span> : state.status === "ok" && !changed ? <span className="text-success">Saved</span> : null}
      </span>
    </form>
  );
}

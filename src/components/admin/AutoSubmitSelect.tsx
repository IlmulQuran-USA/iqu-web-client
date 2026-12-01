"use client";

import { startTransition, useActionState } from "react";
import { adminAction, type AdminActionState } from "@/app/actions/admin";
import { cn } from "@/lib/cn";

/*
 * The inline status select of the live plugin's lists: choosing a status
 * saves it at once (and logs it). The answer is announced; an error keeps the
 * old value. Without JavaScript the visible "Save" button submits instead.
 */
export function AutoSubmitSelect({
  name,
  value,
  options,
  hidden,
  label,
}: {
  name: string;
  value: string;
  options: { value: string; label: string }[];
  hidden: Record<string, string>;
  label: string;
}) {
  const [state, action, pending] = useActionState<AdminActionState, FormData>(adminAction, { status: "idle" });
  return (
    <form action={action} className="flex items-center gap-2">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="sr-only" htmlFor={`${hidden.ref}-${name}`}>
        {label}
      </label>
      <select
        id={`${hidden.ref}-${name}`}
        name={name}
        defaultValue={value}
        disabled={pending}
        onChange={(e) => {
          const data = new FormData(e.currentTarget.form!);
          startTransition(() => action(data));
        }}
        className={cn("min-h-11 rounded-input border border-field-border bg-paper px-2 text-ui text-ink hov:border-ink", state.status === "error" && "border-danger")}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="min-h-11 rounded-button border border-rule px-2 text-ui">
          Save
        </button>
      </noscript>
      <span aria-live="polite" className="text-ui-xs">
        {state.status === "error" ? <span className="text-danger">{state.message}</span> : state.status === "ok" ? <span className="text-success">Saved</span> : null}
      </span>
    </form>
  );
}

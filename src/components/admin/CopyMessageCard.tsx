"use client";

import { ExternalLink } from "lucide-react";
import { useId, useState } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { ActionForm } from "./ActionForm";

/*
 * CopyMessageCard (plan §8; live plugin P7 message card): the WhatsApp-ready
 * text for a family, one of four kinds, with Copy, Open in WhatsApp (the
 * admin presses send there; nothing is sent automatically) and "Mark as sent
 * on WhatsApp" (logged). The text stays visible and selectable, so it can be
 * copied by hand where the Clipboard API is missing.
 */

export type MessageOption = { kind: string; label: string; text: string; href: string | null };

export function CopyMessageCard({ options, initial, familyId, preview, warning = null }: { options: MessageOption[]; initial: string; familyId: string; preview: boolean; warning?: string | null }) {
  const [kind, setKind] = useState(initial);
  const id = useId();
  const current = options.find((o) => o.kind === kind) ?? options[0];
  return (
    <div className="space-y-3">
      <label htmlFor={`${id}-kind`} className="flex flex-col gap-1 text-ui font-medium text-ink">
        Message
        <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value)} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body font-normal text-ink hov:border-ink">
          {options.map((o) => (
            <option key={o.kind} value={o.kind}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <pre id={`${id}-text`} className="max-h-80 overflow-y-auto rounded-input bg-surface-2 p-3 font-sans text-ui whitespace-pre-wrap text-ink">
        {current.text}
      </pre>
      {warning ? (
        <p role="note" className="rounded-input bg-warning-tint px-3 py-2 text-ui text-warning">
          {warning}
        </p>
      ) : null}
      {preview ? <p className="text-ui-xs text-ink-muted">Preview: the live adapter puts the family&rsquo;s own secure payment link in place of the bracketed text.</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton value={current.text} label="message" />
        {current.href ? (
          <a href={current.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-button border border-rule px-4 text-ui text-ink hov:bg-surface-2">
            Open in WhatsApp
            <ExternalLink aria-hidden="true" strokeWidth={1.5} className="size-4" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : (
          <span className="text-ui text-ink-muted">No WhatsApp number on file.</span>
        )}
        <ActionForm hidden={{ k: "fam.link", familyId, channel: "whatsapp" }} submit="Mark as sent on WhatsApp" done="Marked as sent on WhatsApp." inline variant="ghost" />
      </div>
    </div>
  );
}

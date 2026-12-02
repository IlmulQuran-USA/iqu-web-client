"use client";

import { CircleAlert, Paperclip, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ATTACH_ACCEPT, ATTACH_HINT, attachmentProblem, sizeText } from "@/lib/family/attachments";

/*
 * Attach a file (portal Batch 4): a photo, a PDF or a recording, up to 10 MB.
 * The file input has no name, so the file itself is never sent with the form;
 * a hidden field carries only its name, size and type. On the preview that is
 * all there is ("the file stays on your device"); the live system uploads the
 * file to private storage first (src/data/contracts/family.ts Attachment).
 * The check runs when a file is chosen (a choice, not a keystroke) and again
 * on the server. The form's reset clears it.
 */
export function Attach({ id, preview, error, label = "Attach a file" }: { id: string; preview: boolean; error?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; size: number; type: string } | null>(null);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const hintId = useId();
  const labelId = useId();
  const buttonId = useId();
  const message = problem ?? (file ? undefined : error);

  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const clear = () => {
      setFile(null);
      setProblem(undefined);
    };
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);

  function choose() {
    const f = input.current?.files?.[0];
    if (!f) return;
    const next = { name: f.name, size: f.size, type: f.type };
    const why = attachmentProblem(next);
    setProblem(why ?? undefined);
    setFile(why ? null : next);
    if (why && input.current) input.current.value = "";
  }

  function remove() {
    setFile(null);
    setProblem(undefined);
    if (input.current) {
      input.current.value = "";
      input.current.focus();
    }
  }

  return (
    <div className="flex flex-col">
      <span id={labelId} className="text-ui font-medium text-ink">
        {label} <span className="font-normal text-ink-muted">(optional)</span>
      </span>
      <p id={hintId} className="mt-1 max-w-measure text-ui text-ink-muted">
        {ATTACH_HINT}
        {preview ? " Preview: the file stays on your device; only its name is sent." : null}
      </p>
      <input type="hidden" name="file" value={file ? JSON.stringify(file) : ""} />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input
          ref={input}
          id={id}
          type="file"
          accept={ATTACH_ACCEPT}
          onChange={choose}
          aria-labelledby={`${labelId} ${buttonId}`}
          aria-describedby={[hintId, message ? `${id}-error` : null].filter(Boolean).join(" ")}
          aria-invalid={message ? true : undefined}
          className="peer sr-only"
        />
        <label
          htmlFor={id}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-button border border-field-border bg-paper px-4 text-ui font-medium text-ink transition-colors duration-(--duration-micro) ease-riwaq hov:border-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--focus)"
        >
          <Paperclip aria-hidden="true" strokeWidth={1.5} className="size-4" />
          <span id={buttonId}>{file ? "Choose another file" : "Choose a file"}</span>
        </label>
        {file ? (
          <span className="inline-flex min-w-0 items-center gap-1 rounded-chip bg-surface-2 py-1 pr-1 pl-3 text-ui text-ink">
            <span className="min-w-0 truncate">
              {file.name} · {sizeText(file.size)}
            </span>
            <button type="button" onClick={remove} className="inline-flex size-11 shrink-0 items-center justify-center rounded-chip text-ink-muted hov:text-ink">
              <X aria-hidden="true" strokeWidth={1.5} className="size-4" />
              <span className="sr-only">Remove {file.name}</span>
            </button>
          </span>
        ) : null}
      </div>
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

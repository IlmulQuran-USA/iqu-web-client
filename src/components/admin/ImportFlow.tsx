"use client";

import { CircleAlert, CircleCheck, Download } from "lucide-react";
import { startTransition, useActionState, useMemo, useRef, useState, type FormEvent } from "react";
import { importAction, type ImportState } from "@/app/actions/admin";
import { Button } from "@/components/ui/Button";
import { StatusChip } from "./StatusChip";

/*
 * The import screen (live plugin P12) over the P5 checker: upload a CSV
 * (1 MB, 500 rows, the 22 columns, 6 required) → a preview where every row
 * is OK, Warning or Rejected with its messages ("Only problems" narrows it)
 * → Import the rows that passed. The same file is sent again and checked
 * again on the server; a preview is kept for 1 hour. "Validate only" checks
 * and never offers the import. The results file lists every row.
 */

const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const LEVEL = { ok: { label: "OK", tone: "success" }, warning: { label: "Warning", tone: "warning" }, error: { label: "Rejected", tone: "danger" } } as const;

export function ImportFlow({ sample, preview: isPreview = false }: { sample: string; preview?: boolean }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importAction, { status: "idle" });
  const file = useRef<File | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const preview = state.status === "preview" || state.status === "done" ? state.preview : null;
  const passed = preview ? preview.counts.ok + preview.counts.warning : 0;
  const results = useMemo(() => (preview ? `data:text/csv;charset=utf-8,${encodeURIComponent(preview.resultsCsv)}` : null), [preview]);

  function check(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    const f = data.get("file");
    file.current = f instanceof File && f.size ? f : null;
    startTransition(() => action(data));
  }

  function runImport() {
    if (pending || !file.current || state.status !== "preview") return;
    const data = new FormData();
    data.set("file", file.current);
    data.set("step", "import");
    data.set("sha", state.preview.sha);
    data.set("created", String(state.preview.created));
    startTransition(() => action(data));
  }

  const rows = preview ? preview.rows.filter((r) => !onlyProblems || r.level !== "ok") : [];

  return (
    <div className="space-y-6">
      <form onSubmit={check} className="space-y-4 rounded-card border border-rule p-5">
        <h2 className="font-display text-heading-md text-ink">1. Check a file</h2>
        <label className="flex flex-col gap-1 text-ui font-medium text-ink">
          CSV file
          <span className="font-normal text-ink-muted">Up to 1 MB and 500 students. Excel? Save the sheet as CSV first.</span>
          <input name="file" type="file" accept=".csv,text/csv" required className="min-h-11 text-body font-normal text-ink file:mr-3 file:min-h-11 file:rounded-button file:border file:border-rule file:bg-paper file:px-4 file:text-ui file:text-ink" />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-ui text-ink">
          <input type="checkbox" name="dry" className="size-4 accent-(--primary)" />
          Validate only (check the file; do not offer the import)
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant={state.status === "preview" ? "secondary" : "primary"} loading={pending && state.status !== "preview"} loadingLabel="Checking">
            Check file
          </Button>
          <a href={sample} download="iqu-import-sample.csv" className="inline-flex min-h-11 items-center gap-1.5 text-ui text-link underline underline-offset-2">
            <Download aria-hidden="true" strokeWidth={1.5} className="size-4" />
            Sample file
          </a>
        </div>
      </form>

      <div aria-live="polite">
        {state.status === "error" ? (
          <p role="alert" className="flex items-start gap-2 rounded-card bg-danger-tint px-4 py-3 text-ui text-danger">
            <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />
            {state.message}
          </p>
        ) : null}
        {state.status === "done" ? (
          <div className="flex items-start gap-2 rounded-card bg-success-tint px-4 py-3 text-ui text-ink">
            <CircleCheck aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0 text-success" />
            <p>
              Imported {state.added} {state.added === 1 ? "student" : "students"} as existing students (no free month){state.warned ? `, ${state.warned} with warnings` : ""}
              {state.noCourse ? `; ${state.noCourse} without a course (choose one before billing)` : ""}
              {state.skipped ? `; ${state.skipped} rejected rows skipped` : ""}. They are in Enrollments and Student billing.{isPreview ? " Preview: kept for this session only." : ""}
            </p>
          </div>
        ) : null}
      </div>

      {preview ? (
        <section aria-labelledby="preview-title" className="space-y-4 rounded-card border border-rule p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="preview-title" className="font-display text-heading-md text-ink">
                2. {state.status === "done" ? "Imported" : "Preview"}: {preview.file}
              </h2>
              <p className="mt-1 flex flex-wrap gap-2 text-ui">
                <StatusChip status="ok" tone="success" label={`${preview.counts.ok} OK`} />
                <StatusChip status="warning" tone="warning" label={`${preview.counts.warning} with warnings`} />
                <StatusChip status="error" tone="danger" label={`${preview.counts.error} rejected`} />
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex min-h-11 items-center gap-2 text-ui text-ink">
                <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} className="size-4 accent-(--primary)" />
                Only problems
              </label>
              {results ? (
                <a href={results} download={`iqu-import-results-${preview.file.replace(/\.csv$/i, "")}.csv`} className="inline-flex min-h-11 items-center gap-1.5 rounded-button border border-rule px-4 text-ui text-ink hov:bg-surface-2">
                  <Download aria-hidden="true" strokeWidth={1.5} className="size-4" />
                  Results file
                </a>
              ) : null}
            </div>
          </div>

          <div className="relative max-h-[32rem] overflow-auto rounded-card border border-rule">
            <table className="w-full min-w-max text-left text-ui">
              <caption className="sr-only">Rows in the file, with the result of the checks</caption>
              <thead className="sticky top-0 bg-surface-2 text-ink-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Row</th>
                  <th scope="col" className="px-3 py-2 font-medium">Student</th>
                  <th scope="col" className="px-3 py-2 font-medium">Course</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Days</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Monthly</th>
                  <th scope="col" className="px-3 py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className="border-t border-rule align-top">
                    <td className="px-3 py-2 tabular-nums text-ink-muted">{r.line}</td>
                    <td className="px-3 py-2">
                      <span className="text-ink">{r.name || "—"}</span>
                      <span className="block text-ui-xs text-ink-muted">{r.email}</span>
                    </td>
                    <td className="px-3 py-2">{r.course || "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.days || "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.level === "error" ? "—" : usd(r.netCents)}</td>
                    <td className="max-w-measure px-3 py-2 whitespace-normal">
                      <StatusChip status={r.level} tone={LEVEL[r.level].tone} label={LEVEL[r.level].label} />
                      {r.messages.length ? (
                        <ul className="mt-1 space-y-0.5 text-ui-xs text-ink-body">
                          {r.messages.map((m) => (
                            <li key={m}>{m}</li>
                          ))}
                        </ul>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 ? <p className="px-4 py-8 text-center text-body text-ink-body">No problems: every row passed.</p> : null}
          </div>

          {state.status === "preview" ? (
            preview.dry ? (
              <p className="text-ui text-ink-muted">Validate only: nothing will be imported. Uncheck Validate only and check the file again to import it.</p>
            ) : passed === 0 ? (
              <p className="text-ui text-ink-muted">No row passed the checks. Fix the file and check it again.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" loading={pending} loadingLabel="Importing" onClick={runImport}>
                  Import {passed} {passed === 1 ? "student" : "students"}
                </Button>
                <span className="text-ui text-ink-muted">Rejected rows are skipped. The file is checked again before anything is saved; this preview is kept for 1 hour.</span>
              </div>
            )
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

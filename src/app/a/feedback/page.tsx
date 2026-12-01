import { ActionForm, Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { when } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { cn } from "@/lib/cn";

/*
 * /a/feedback (spec §7D.6, carried over): considered feedback from students
 * and teachers, newest first, filtered by who sent it, a name or a period;
 * each with an internal note for the team (logged, never shown to them).
 */

export const instant = false;
export const metadata = adminMeta("Feedback", "/a/feedback");

export default async function FeedbackPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/feedback");
  const q = (params.q ?? "").trim().toLowerCase();
  const since = Number(params.since) || 0;
  const items = ctx.snap.feedback
    .filter((f) => !params.from || f.from === params.from)
    .filter((f) => !q || f.name.toLowerCase().includes(q))
    .filter((f) => !since || f.at >= new Date(new Date(ctx.snap.now).getTime() - since * 86_400_000).toISOString())
    .sort((a, b) => b.at.localeCompare(a.at));

  return (
    <AdminShell ctx={ctx} title="Feedback" current="/a/feedback">
      <PageHeader title="Feedback" lead="What students and teachers sent the team. Notes here are internal." />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3" role="search" aria-label="Filter feedback">
        <label className="flex flex-col gap-1 text-ui font-medium text-ink">
          From
          <select name="from" defaultValue={params.from ?? ""} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink">
            <option value="">Students and teachers</option>
            <option value="student">Students</option>
            <option value="teacher">Teachers</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-ui font-medium text-ink">
          Name
          <input type="search" name="q" defaultValue={params.q ?? ""} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink" />
        </label>
        <label className="flex flex-col gap-1 text-ui font-medium text-ink">
          Period
          <select name="since" defaultValue={params.since ?? ""} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink">
            <option value="">Any time</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center rounded-button border border-ink-body px-4 text-ui font-medium text-ink hov:bg-ink/5">
          Apply
        </button>
      </form>

      {items.length === 0 ? (
        <p className="rounded-card border border-rule px-6 py-12 text-center text-body text-ink-body">No feedback matches.</p>
      ) : (
        <ul className="space-y-4">
          {items.map((f) => (
            <li key={f.id} className="rounded-card border border-rule p-5">
              <p className="flex flex-wrap items-center gap-2 text-ui text-ink-muted">
                <StatusChip status={f.from === "teacher" ? "info" : "neutral"} tone={f.from === "teacher" ? "info" : "neutral"} label={f.from === "teacher" ? "Teacher" : "Student"} />
                <span className="font-medium text-ink">{f.name}</span>· {when(f.at)}
              </p>
              <p className="mt-2 max-w-measure text-body text-ink">{f.text}</p>
              {f.attachment ? <p className="mt-1 text-ui text-ink-muted">Attachment: {f.attachment} (files open once storage is connected)</p> : null}
              <ActionForm hidden={{ k: "feedback.note", target: f.id }} submit="Save note" done="Note saved." className={cn("mt-3")} inline>
                <Field label="Internal note" className="min-w-64 flex-1">
                  <input name="note" defaultValue={f.note} className={inputClass} />
                </Field>
              </ActionForm>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}

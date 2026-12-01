import Link from "next/link";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { when } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import type { Flag } from "@/data";
import { cn } from "@/lib/cn";

/*
 * /a/flags (spec §7D.6): only what needs a person's decision. Tabs by kind;
 * each flag says what, who and when, with one action. Deciding needs a
 * short note (kept and logged). An empty queue is the normal state.
 * Nothing here marks attendance: the statuses come from Zoom (spec §7C).
 */

export const instant = false;
export const metadata = adminMeta("Flags", "/a/flags");

const TABS: { key: Flag["kind"] | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "no_show", label: "No-shows" },
  { key: "not_held", label: "Not held" },
  { key: "absences", label: "Absences (3 in a row)" },
  { key: "problem", label: "Problems reported" },
  { key: "licence", label: "Licence conflicts" },
];

const HELP: Record<Flag["kind"], string> = {
  no_show: "The teacher did not join. Arrange a make-up class with the family.",
  not_held: "Neither side joined. Check what happened before the month closes.",
  absences: "The student missed three classes in a row. Call the parent.",
  problem: "A family used Report a problem on a class.",
  licence: "Two classes overlap on one Zoom licence. Move one of them.",
};

export default async function FlagsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/flags");
  const tab = TABS.find((t) => t.key === params.kind)?.key ?? "all";
  const open = ctx.snap.flags.filter((f) => !f.resolved);
  const shown = open.filter((f) => tab === "all" || f.kind === tab);
  const decided = ctx.snap.flags.filter((f) => f.resolved).slice(0, 10);

  return (
    <AdminShell ctx={ctx} title="Flags" current="/a/flags">
      <PageHeader title="Flags" lead="Classes and families that need a decision. Attendance itself comes from Zoom and is never marked by hand." />
      <nav aria-label="Flag kinds" className="mb-4">
        <ul className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const n = t.key === "all" ? open.length : open.filter((f) => f.kind === t.key).length;
            return (
              <li key={t.key}>
                <Link href={t.key === "all" ? "/a/flags" : `/a/flags?kind=${t.key}`} aria-current={tab === t.key ? "true" : undefined} scroll={false} className={cn("inline-flex min-h-11 items-center gap-2 rounded-button border px-3 text-ui", tab === t.key ? "border-accent-strong bg-tint font-medium text-ink" : "border-rule text-ink-body hov:bg-surface-2")}>
                  {t.label}
                  <span className="tabular-nums text-ink-muted">{n}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {shown.length === 0 ? (
        <div className="rounded-card border border-rule px-6 py-12 text-center">
          <p className="font-display text-heading-md text-ink">Nothing needs a decision.</p>
          <p className="mt-2 text-body text-ink-body">That is the normal state. New flags appear here as classes happen.</p>
        </div>
      ) : (
        <ul className="divide-y divide-rule rounded-card border border-rule">
          {shown.map((f) => (
            <li key={f.id} className="flex flex-wrap items-start justify-between gap-4 px-4 py-4">
              <div className="min-w-0 space-y-1">
                <p className="flex flex-wrap items-center gap-2 text-body font-medium text-ink">
                  <StatusChip status={f.kind === "no_show" || f.kind === "licence" ? "failed" : "pending_review"} label={f.title} />
                  {f.who}
                </p>
                <p className="text-ui text-ink-muted">{when(f.at)}</p>
                <p className="text-ui text-ink-body">{HELP[f.kind]}</p>
              </div>
              <ActionDialog trigger={f.action} title={f.title} description={`${f.who} · ${when(f.at)}. ${HELP[f.kind]}`} hidden={{ k: "flag.resolve", target: f.id, done: "Decision saved." }} submit="Save decision">
                <Field label="What was decided" hint="Kept with the flag and in the audit log.">
                  <textarea name="note" rows={3} required minLength={3} className={inputClass} />
                </Field>
              </ActionDialog>
            </li>
          ))}
        </ul>
      )}

      {decided.length ? (
        <section className="mt-8" aria-labelledby="decided">
          <h2 id="decided" className="mb-3 font-display text-heading-md text-ink">
            Recently decided
          </h2>
          <ul className="space-y-1 text-ui text-ink-body">
            {decided.map((f) => (
              <li key={f.id}>
                {f.title} · {f.who} · {when(f.at)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </AdminShell>
  );
}

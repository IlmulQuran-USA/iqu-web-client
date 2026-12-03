import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { day, money, when } from "@/components/admin/format";
import { Bars, Kpis, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { CopyButton } from "@/components/ui/CopyButton";
import { FIVE_BEFORE_FIVE, FIVE_BEFORE_FIVE_SOURCE } from "@/lib/admin/birthday";
import { dashboard, FEE_PILL_LABEL, feePill, type FeePill } from "@/lib/admin/kpis";
import { PROGRAM_LABEL, STATUS_LABEL } from "@/lib/admin/tables";

/*
 * /a/overview: the live plugin's dashboard (P1; parity audit gaps 14 and 15, live iqu-registration 3.7.22). Cards
 * (total, monthly students by who added them, Summer L1/L2, Weekend new/existing, Collected via Stripe all time), the
 * enrollment breakdown, status overview, the six-row online-enrollment funnel, today's birthdays with the A/B wishes
 * and "Send wishes" (WhatsApp, sent by hand; nothing is sent automatically), registrations per week (imports left
 * out), referral sources (top 8), Collected via Stripe by program, and Recent submissions with the fee pill, View and
 * Delete. Times in CT with the label (D6), never Dhaka unlabelled.
 */

export const instant = false;
export const metadata = adminMeta("Overview", "/a/overview");

const PILL_TONE: Record<FeePill, "success" | "info" | "danger" | "neutral"> = { received: "success", free: "info", failed: "danger", pending: "neutral" };
const link = "inline-flex min-h-11 items-center text-link underline underline-offset-2";

export default async function OverviewPage() {
  const ctx = await adminContext("/a/overview");
  const s = ctx.snap;
  const d = dashboard(s);
  return (
    <AdminShell ctx={ctx} title="Overview" current="/a/overview">
      <PageHeader title="Overview" lead="Enrollments at a glance. Open a list for the details." />
      <Kpis
        items={[
          { label: "Total enrollments", value: d.total, note: "not archived" },
          { label: "Free enrollment", value: d.free.total, note: `${d.free.website} from the website · ${d.free.imported} imported · ${d.free.admin} added by the team` },
          { label: "Summer 2026", value: d.summer.l1 + d.summer.l2, note: `Level 1: ${d.summer.l1} · Level 2: ${d.summer.l2}` },
          { label: "Weekend", value: d.weekend.fresh + d.weekend.existing, note: `${d.weekend.fresh} new · ${d.weekend.existing} existing` },
          { label: "Collected via Stripe", value: money(d.stripe.total), note: "all time, less refunds; Stripe fees not taken off" },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Enrollment breakdown" actions={<span className="text-ui text-ink-muted tabular-nums">{d.total} total</span>}>
          <Bars title="Enrollments by program, all time" rows={d.breakdown} />
        </Panel>
        <Panel title="Status overview">
          <ul className="flex flex-wrap gap-2">
            {d.status.map((x) => (
              <li key={x.label}>
                <Link href={`/a/registrations?status=${x.label}`} className="inline-flex min-h-11 items-center gap-2 rounded-button border border-rule px-3 text-ui text-ink-body hov:bg-surface-2">
                  <StatusChip status={x.label} label={STATUS_LABEL[x.label] ?? x.label} />
                  <span className="tabular-nums">{x.value}</span>
                  <span className="text-ink-muted tabular-nums">{d.total ? Math.round((x.value / d.total) * 100) : 0}%</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Online enrollment" actions={<span className="text-ui text-ink-muted">Started and completed are counted separately</span>}>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {d.funnel.map((f) => (
              <div key={f.key} className="rounded-input bg-surface-2 px-3 py-2">
                <dt className="text-ui-xs text-ink-muted">{f.label}</dt>
                <dd className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-heading-lg tabular-nums text-ink">{f.value}</span>
                  <Link href={f.href} className={`${link} text-ui-xs`}>
                    Open<span className="sr-only"> {f.label}</span>
                  </Link>
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title="Today's birthdays" id="birthdays">
          {d.birthdays.length === 0 ? (
            <p className="text-ui text-ink-muted">No birthdays today.</p>
          ) : (
            <div className="space-y-4">
              <ul className="divide-y divide-rule">
                {d.birthdays.map((b) => (
                  <li key={b.reference} className="space-y-2 py-3 first:pt-0">
                    <p className="text-ui text-ink">
                      <Link href={`/a/registrations/${b.reference}`} className="font-medium text-link underline-offset-2 hov:underline">
                        {b.name}
                      </Link>{" "}
                      turns {b.age}
                    </p>
                    <p className="text-ui text-ink-body">
                      {b.guardian ? <>Guardian: {b.guardian} · </> : null}
                      WhatsApp: {b.whatsapp || "none on file"}
                    </p>
                    <p className="text-ui-xs text-ink-muted">Message {b.version}: {b.to === "student" ? "to the student (18 or older)" : "to the parent or guardian (under 18)"}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {b.href ? (
                        <a href={b.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-button border border-rule px-4 text-ui text-ink hov:bg-surface-2">
                          Send wishes<span className="sr-only"> to {b.name}</span>
                          <ExternalLink aria-hidden="true" strokeWidth={1.5} className="size-4" />
                          <span className="sr-only">(opens WhatsApp in a new tab)</span>
                        </a>
                      ) : (
                        <button type="button" disabled aria-describedby={`nowa-${b.reference}`} className="inline-flex min-h-11 items-center rounded-button border border-rule px-4 text-ui text-ink-muted">
                          Send wishes
                        </button>
                      )}
                      {b.href ? null : (
                        <span id={`nowa-${b.reference}`} className="text-ui-xs text-ink-muted">
                          No WhatsApp number on file
                        </span>
                      )}
                      <CopyButton value={b.message} label={`birthday wishes for ${b.name}`} />
                    </div>
                    <details className="text-ui">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-link underline underline-offset-2">Read the message</summary>
                      <pre className="mt-1 max-h-64 overflow-y-auto rounded-input bg-surface-2 p-3 font-sans text-ui whitespace-pre-wrap text-ink">{b.message}</pre>
                    </details>
                  </li>
                ))}
              </ul>
              <figure className="rounded-input border-l-2 border-rule bg-surface-2 px-4 py-3">
                <blockquote className="text-ui leading-relaxed text-ink">&ldquo;{FIVE_BEFORE_FIVE}&rdquo;</blockquote>
                <figcaption className="mt-1 text-ui-xs text-ink-muted">The Prophet ﷺ, reported by {FIVE_BEFORE_FIVE_SOURCE}. Quoted in both messages.</figcaption>
              </figure>
            </div>
          )}
        </Panel>
        <Panel title="Enrollments per week">
          <Bars title="Enrollments per week, the last 6 weeks (week starting; imported students left out)" rows={d.weeks.map((w) => ({ label: day(w.label).replace(/ \d{4}$/, ""), value: w.value }))} />
        </Panel>
        <Panel title="How they heard about us">
          <Bars title="Referral sources, top 8" rows={d.referral.slice(0, 8)} />
        </Panel>
        <Panel title="Collected via Stripe" actions={<span className="font-display text-heading-md tabular-nums text-ink">{money(d.stripe.total)}</span>}>
          <Bars title="By program, all time (the same total as the card)" rows={d.stripe.parts} format={money} />
        </Panel>
      </div>

      <Panel title="Recent submissions" className="mt-6">
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[56rem] text-left text-ui">
            <caption className="sr-only">The 8 most recent enrollments</caption>
            <thead className="text-ui-xs text-ink-muted">
              <tr>
                {["ID", "Student", "Type", "Email", "Status", "Referral", "Fee", "Registered (CT)", "Action"].map((h) => (
                  <th key={h} scope="col" className="py-2 pr-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.recent.map((r) => {
                const pill = feePill(s, r);
                const open = r.reviewReasons.filter((x) => !x.resolvedAt).length;
                const name = `${r.firstName} ${r.lastName}`;
                return (
                  <tr key={r.reference} className="border-t border-rule align-middle">
                    <td className="py-1 pr-4 font-mono text-ui-xs tabular-nums text-ink-body">{r.reference}</td>
                    <th scope="row" className="py-1 pr-4 font-medium text-ink">
                      {name}
                    </th>
                    <td className="py-1 pr-4 text-ink-body">{PROGRAM_LABEL[r.program]}</td>
                    <td className="max-w-56 truncate py-1 pr-4 text-ink-body">{r.email}</td>
                    <td className="py-1 pr-4">
                      <span className="flex flex-wrap gap-1">
                        <StatusChip status={r.status} label={STATUS_LABEL[r.status]} />
                        {open ? <StatusChip status="review" tone="warning" label={open === 1 ? "Needs review" : `Needs review · ${open}`} /> : null}
                      </span>
                    </td>
                    <td className="py-1 pr-4 text-ink-body">{r.referral ? r.referral.replace("_", " / ") : "—"}</td>
                    <td className="py-1 pr-4">{pill ? <StatusChip status={`fee-${pill}`} tone={PILL_TONE[pill]} label={FEE_PILL_LABEL[pill]} /> : <span className="text-ink-muted">—</span>}</td>
                    <td className="py-1 pr-4 whitespace-nowrap text-ink-body">{when(r.createdAt)}</td>
                    <td className="py-1">
                      <span className="flex items-center gap-1">
                        <Link href={`/a/registrations/${r.reference}`} className={`${link} px-1`}>
                          View<span className="sr-only"> {name}</span>
                        </Link>
                        <ActionDialog
                          trigger="Delete"
                          triggerVariant="ghost"
                          title={`Delete ${name}?`}
                          description="This cannot be undone. A student with billing history or ledger rows can only be archived. Type the student's full name to confirm."
                          hidden={{ k: "reg.delete", ref: r.reference, done: "Deleted." }}
                          submit="Delete for good"
                          danger
                        >
                          <Field label="Full name">
                            <input name="typedName" autoComplete="off" className={inputClass} />
                          </Field>
                        </ActionDialog>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </AdminShell>
  );
}

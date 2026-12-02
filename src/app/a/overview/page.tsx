import Link from "next/link";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { day, money, when } from "@/components/admin/format";
import { Bars, Kpis, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { CopyButton } from "@/components/ui/CopyButton";
import { dashboard } from "@/lib/admin/kpis";
import { STATUS_LABEL } from "@/lib/admin/tables";

/*
 * /a/overview: the live plugin's dashboard (P1). Cards (total, this month by
 * source, Summer L1/L2, Weekend new/existing, collected through Stripe this
 * month), the online-enrollment funnel, status overview, registrations per
 * week (6 weeks), referral sources, recent submissions, and today's
 * birthdays with "Copy wishes" (a WhatsApp text sent by hand; nothing is
 * sent automatically). Times in CT with the label.
 */

export const instant = false;
export const metadata = adminMeta("Overview", "/a/overview");

const wishes = (first: string) => `As-salamu alaykum! Happy birthday to ${first} from everyone at Ilm-Ul-Quran USA. May Allah bless ${first} with beneficial knowledge, good health and a heart attached to the Quran. Ameen.`;

export default async function OverviewPage() {
  const ctx = await adminContext("/a/overview");
  const d = dashboard(ctx.snap);
  return (
    <AdminShell ctx={ctx} title="Overview" current="/a/overview">
      <PageHeader title="Overview" lead="Enrollments at a glance. Open a list for the details." />
      <Kpis
        items={[
          { label: "Enrollments", value: d.total, note: "not archived" },
          { label: "This month", value: d.month.website + d.month.imported + d.month.admin, note: `website ${d.month.website} · imported ${d.month.imported} · team ${d.month.admin}` },
          { label: "Summer 2026", value: d.summer.l1 + d.summer.l2, note: `Level 1: ${d.summer.l1} · Level 2: ${d.summer.l2}` },
          { label: "Weekend", value: d.weekend.fresh + d.weekend.existing, note: `new ${d.weekend.fresh} · existing ${d.weekend.existing}` },
          { label: "Collected via Stripe", value: money(d.stripeThisMonth), note: "this month" },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Online enrollment">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Monthly from the website", d.funnel.started],
              ["Card pending", d.funnel.cardPending],
              ["Pending review", d.funnel.review],
              ["Enrolled", d.funnel.enrolled],
            ].map(([label, n]) => (
              <div key={label} className="rounded-input bg-surface-2 px-3 py-2">
                <dt className="text-ui-xs text-ink-muted">{label}</dt>
                <dd className="font-display text-heading-lg tabular-nums text-ink">{n}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-ui text-ink-muted">
            <Link href="/a/registrations?status=card_pending" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Card pending</Link> · <Link href="/a/review" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Review queue</Link>
          </p>
        </Panel>
        <Panel title="Status overview">
          <ul className="flex flex-wrap gap-2">
            {d.status.map((x) => (
              <li key={x.label}>
                <Link href={`/a/registrations?status=${x.label}`} className="inline-flex min-h-11 items-center gap-2 rounded-button border border-rule px-3 text-ui text-ink-body hov:bg-surface-2">
                  <StatusChip status={x.label} label={STATUS_LABEL[x.label] ?? x.label} />
                  <span className="tabular-nums">{x.value}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Enrollments per week">
          <Bars title="Enrollments per week, the last 6 weeks (week starting)" rows={d.weeks.map((w) => ({ label: day(w.label).replace(/ \d{4}$/, ""), value: w.value }))} />
        </Panel>
        <Panel title="How they heard about us">
          <Bars title="Referral sources" rows={d.referral} />
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title="Recent submissions">
          <ul className="divide-y divide-rule text-ui">
            {d.recent.map((r) => (
              <li key={r.reference} className="flex flex-wrap items-center justify-between gap-2 py-1">
                <Link href={`/a/registrations/${r.reference}`} className="inline-flex min-h-11 items-center font-medium text-link underline-offset-2 hov:underline">
                  {r.firstName} {r.lastName}
                </Link>
                <span className="flex items-center gap-2 text-ink-muted">
                  {when(r.createdAt)}
                  <StatusChip status={r.status} label={STATUS_LABEL[r.status]} />
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Today's birthdays">
          {d.birthdays.length === 0 ? (
            <p className="text-ui text-ink-muted">No birthdays today.</p>
          ) : (
            <ul className="space-y-3">
              {d.birthdays.map((r) => (
                <li key={r.reference} className="space-y-1">
                  <p className="text-ui text-ink">
                    {r.firstName} {r.lastName} turns {r.age}
                  </p>
                  <CopyButton value={wishes(r.firstName)} label={`birthday wishes for ${r.firstName}`} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </AdminShell>
  );
}

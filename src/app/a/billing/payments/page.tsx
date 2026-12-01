import Link from "next/link";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { day, money, month } from "@/components/admin/format";
import { Bars, Kpis, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { collected, lastMonths, monthOf, paymentKpis, refunded } from "@/lib/admin/kpis";
import { paymentsTable } from "@/lib/admin/tables";

/*
 * /a/billing/payments: tuition numbers (live plugin P8). Cards (collected vs
 * last month, expected, outstanding, collection rate, families on billing,
 * monthly recurring, average per family); Needs attention; Upcoming 30 days;
 * Payments for the chosen month (filters and export follow the page);
 * charts over 6 or 12 months, each with "View as table"; and how the numbers
 * are worked out. Money in USD; dates as 30 Aug 2026.
 */

export const instant = false;
export const metadata = adminMeta("Payments", "/a/billing/payments");

export default async function PaymentsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/billing/payments");
  const s = ctx.snap;
  const current = monthOf(s.anchor);
  const ym = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month! : current;
  const span = params.span === "12" ? 12 : 6;
  const k = paymentKpis(s, ym);
  const months = lastMonths(current, 12);
  const series = lastMonths(ym, span);
  const family = (id: string) => s.families.find((f) => f.id === id)?.guardianName ?? id;
  const attention = s.billing.filter((b) => ["past_due", "unpaid", "review", "bank_verification"].includes(b.status) || b.owedMonths.length);
  const horizon = new Date(new Date(`${s.anchor}T12:00:00Z`).getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
  const upcoming = s.billing.filter((b) => b.nextChargeOn && b.nextChargeOn >= s.anchor && b.nextChargeOn <= horizon && b.monthlyCents > 0);
  const failedIn = (m: string) => s.billing.reduce((n, b) => n + b.payments.filter((p) => p.status === "failed" && p.month === m).length, 0);
  const delta = k.lastMonth ? Math.round(((k.collected - k.lastMonth) / k.lastMonth) * 100) : null;

  return (
    <AdminShell ctx={ctx} title="Payments" current="/a/billing/payments">
      <PageHeader title="Payments" lead={`Tuition collected and expected for ${month(ym)}. Families are charged on the 1st.`} />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-ui font-medium text-ink">
          Month
          <select name="month" defaultValue={ym} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink">
            {months.slice().reverse().map((m) => (
              <option key={m} value={m}>
                {month(m)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-ui font-medium text-ink">
          Charts
          <select name="span" defaultValue={String(span)} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink">
            <option value="6">Last 6 months</option>
            <option value="12">Last 12 months</option>
          </select>
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center rounded-button border border-ink-body px-4 text-ui font-medium text-ink hov:bg-ink/5">
          Show
        </button>
      </form>

      <Kpis
        items={[
          { label: "Collected", value: money(k.collected), note: delta === null ? `last month ${money(k.lastMonth)}` : `${delta >= 0 ? "+" : "−"}${Math.abs(delta)}% on last month (${money(k.lastMonth)})` },
          { label: "Expected this month", value: money(k.expected) },
          { label: "Outstanding", value: money(k.outstanding), tone: k.outstanding ? "danger" : undefined },
          { label: "Collection rate", value: k.rate === null ? "—" : `${k.rate}%` },
          { label: "Families on billing", value: k.families },
          { label: "Monthly recurring", value: money(k.recurring), note: "active families" },
          { label: "Average per family", value: money(k.average) },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Needs attention">
          {attention.length === 0 ? (
            <p className="text-body text-ink-body">No payment problems.</p>
          ) : (
            <ul className="divide-y divide-rule text-ui">
              {attention.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/a/billing/families/${b.familyId}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                    {family(b.familyId)}
                  </Link>
                  <span className="flex items-center gap-2">
                    <StatusChip status={b.status} />
                    {b.owedMonths.length ? <span className="tabular-nums text-danger">owes {money(b.owedMonths.reduce((n, m) => n + m.amountCents, 0))}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Upcoming 30 days">
          {upcoming.length === 0 ? (
            <p className="text-body text-ink-body">No charges in the next 30 days.</p>
          ) : (
            <ul className="divide-y divide-rule text-ui">
              {upcoming.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/a/billing/families/${b.familyId}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                    {family(b.familyId)}
                  </Link>
                  <span className="text-ink-body">
                    {day(b.nextChargeOn)} · <span className="tabular-nums">{money(b.monthlyCents)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-ui text-ink-muted">Total {money(upcoming.reduce((n, b) => n + b.monthlyCents, 0))}</p>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Collected per month">
          <Bars title={`Collected, last ${span} months (USD)`} rows={series.map((m) => ({ label: month(m), value: collected(s, m) }))} format={money} />
        </Panel>
        <Panel title="Failed payments">
          <Bars title={`Failed payments, last ${span} months`} rows={series.map((m) => ({ label: month(m), value: failedIn(m) }))} />
        </Panel>
        <Panel title="Refunds">
          <Bars title={`Refunded, last ${span} months (USD)`} rows={series.map((m) => ({ label: month(m), value: refunded(s, m) }))} format={money} />
        </Panel>
      </div>

      <section className="mt-8" aria-labelledby="month-payments">
        <h2 id="month-payments" className="mb-4 font-display text-heading-lg text-ink">
          Payments for {month(ym)}
        </h2>
        <DataTable
          def={paymentsTable}
          snap={s}
          params={{ ...params, month: ym }}
          basePath="/a/billing/payments"
          keep={["month", "span"]}
          show={["date", "family", "month", "amount", "refunded", "method", "status", "attempts"]}
          empty="No payments in this month."
          render={{
            date: (x) => day(x.p.on),
            month: (x) => month(x.p.month),
            amount: (x) => money(x.p.amountCents),
            refunded: (x) => (x.p.refundedCents ? money(x.p.refundedCents) : "—"),
            family: (x) => (
              <Link href={`/a/billing/families/${x.b.familyId}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                {x.family}
              </Link>
            ),
            status: (x) => <StatusChip status={x.p.status} />,
          }}
        />
      </section>

      <details className="mt-8 rounded-card border border-rule p-5">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-display text-heading-md text-ink">How these numbers work</summary>
        <ul className="mt-3 max-w-measure list-disc space-y-1 pl-5 text-ui text-ink-body">
          <li>Collected: payments received in the month, less what was refunded of them.</li>
          <li>Expected: the monthly total of every family whose billing runs (active, payment problems, waiting for the first charge, ending).</li>
          <li>Outstanding: earlier unpaid months, plus this month&rsquo;s failed payments.</li>
          <li>Collection rate: collected ÷ expected.</li>
          <li>Monthly recurring: the monthly total of active families only. Full scholarships are never charged and are not counted.</li>
        </ul>
      </details>
    </AdminShell>
  );
}

import Link from "next/link";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { day, money, month } from "@/components/admin/format";
import { Kpis, PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { lastMonths, monthCards, monthOf } from "@/lib/admin/kpis";
import { fullFeeCents } from "@/lib/admin/ops";
import { BILLING_PILL, billingPill, paymentsTable } from "@/lib/admin/tables";
import { billingReportTable, notSetUpTable, reconciliationTable } from "@/lib/admin/tables-more";
import { cn } from "@/lib/cn";

/*
 * /a/billing/reports (live plugin P10): month cards (collected, billed,
 * outstanding, refunded, not set up, and waived only in a month that has
 * one) and four datasets: students (without those who left), payments,
 * reconciliation (with "Due, no invoice yet", most owed first) and not set
 * up (any month). Import sits on the toolbar. Each dataset is sortable with
 * a totals line, and its export runs on the server with the visible filters.
 */

export const instant = false;
export const metadata = adminMeta("Billing reports", "/a/billing/reports");

const DATASETS = [
  { key: "students", label: "Students" },
  { key: "payments", label: "Payments" },
  { key: "reconciliation", label: "Reconciliation" },
  { key: "not-set-up", label: "Not set up" },
] as const;

export default async function BillingReportsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/billing/reports");
  const s = ctx.snap;
  const current = monthOf(s.anchor);
  const ym = /^\d{4}-\d{2}$/.test(params.month ?? "") ? params.month! : current;
  const set = DATASETS.find((d) => d.key === params.set)?.key ?? "students";
  const c = monthCards(s, ym);
  const href = (patch: Record<string, string>) => `/a/billing/reports?${new URLSearchParams({ month: ym, set, ...patch })}`;
  const base = { month: ym, set };

  return (
    <AdminShell ctx={ctx} title="Billing reports" current="/a/billing/reports">
      <PageHeader title="Billing reports" lead={`Tuition for ${month(ym)}, and the data behind it.`} />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <input type="hidden" name="set" value={set} />
        <label className="flex flex-col gap-1 text-ui font-medium text-ink">
          Month
          <select name="month" defaultValue={ym} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink">
            {lastMonths(current, 12).reverse().map((m) => (
              <option key={m} value={m}>
                {month(m)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center rounded-button border border-ink-body px-4 text-ui font-medium text-ink hov:bg-ink/5">
          Show
        </button>
        <Link href="/a/billing/import" className="ml-auto inline-flex min-h-11 items-center rounded-button px-3 text-ui text-ink underline-offset-4 hov:underline">
          Import
        </Link>
      </form>
      <Kpis
        items={[
          { label: "Collected", value: money(c.collected) },
          { label: "Billed", value: money(c.billed) },
          { label: "Outstanding", value: money(c.outstanding), tone: c.outstanding ? "danger" : undefined },
          { label: "Refunded", value: money(c.refunded) },
          { label: "Not set up", value: money(c.notSetUp), note: "a month, links not used yet" },
          // Live: waived months get their own card only in a month that has one.
          ...(c.waived ? [{ label: "Waived", value: money(c.waived), note: "not charged (waived)" }] : []),
        ]}
      />

      <nav aria-label="Datasets" className="mt-8 mb-4">
        <ul className="flex flex-wrap gap-2">
          {DATASETS.map((d) => (
            <li key={d.key}>
              <Link
                href={href({ set: d.key })}
                aria-current={set === d.key ? "true" : undefined}
                scroll={false}
                className={cn("inline-flex min-h-11 items-center rounded-button border px-3 text-ui", set === d.key ? "border-accent-strong bg-tint font-medium text-ink" : "border-rule text-ink-body hov:bg-surface-2")}
              >
                {d.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {set === "students" ? (
        <>
          <DataTable def={billingReportTable} snap={s} params={{ ...params, ...base }} basePath="/a/billing/reports" keep={["month", "set"]} show={["ref", "student", "course", "regular", "discount", "monthly", "billing"]} render={{ regular: (x) => money(fullFeeCents(x.r)), discount: (x) => (x.r.agreedFeeCents === null ? "—" : money(Math.max(0, (fullFeeCents(x.r) ?? 0) - x.r.agreedFeeCents))), monthly: (x) => (x.r.agreedFeeCents === 0 ? "Scholarship" : money(x.r.agreedFeeCents ?? fullFeeCents(x.r))), billing: (x) => <StatusChip status={billingPill(x)} label={BILLING_PILL[billingPill(x)]} /> }} />
          <p className="mt-2 text-ui text-ink">
            Total monthly: <strong className="tabular-nums">{money(s.registrations.filter((r) => r.program === "monthly" && !r.archived && !r.leftAt).reduce((n, r) => n + (r.agreedFeeCents ?? fullFeeCents(r) ?? 0), 0))}</strong>
          </p>
        </>
      ) : null}
      {set === "payments" ? (
        <>
          <DataTable def={paymentsTable} snap={s} params={{ ...params, ...base }} basePath="/a/billing/reports" keep={["month", "set"]} render={{ date: (x) => day(x.p.on), month: (x) => month(x.p.month), amount: (x) => money(x.p.amountCents), refunded: (x) => (x.p.refundedCents ? money(x.p.refundedCents) : "—"), status: (x) => <StatusChip status={x.p.status} /> }} />
          <p className="mt-2 text-ui text-ink">
            Total paid for {month(ym)}: <strong className="tabular-nums">{money(s.billing.reduce((n, b) => n + b.payments.filter((p) => p.month === ym && p.status === "paid").reduce((m, p) => m + p.amountCents - (p.refundedCents ?? 0), 0), 0))}</strong>
          </p>
        </>
      ) : null}
      {set === "reconciliation" ? (
        <>
          <DataTable def={reconciliationTable} snap={s} params={{ ...params, ...base }} basePath="/a/billing/reports" keep={["month", "set"]} render={{ expected: (x) => money(x.expected), paid: (x) => money(x.paid), difference: (x) => <span className={x.paid - x.expected < 0 ? "text-danger" : undefined}>{money(x.paid - x.expected)}</span>, invoice: (x) => (x.invoice === "Due, no invoice yet" ? <StatusChip status="due" tone="warning" label={x.invoice} /> : x.invoice), status: (x) => <StatusChip status={x.b.status} /> }} />
          <p className="mt-2 text-ui text-ink-muted">Expected is what was invoiced for {month(ym)} (refunded invoices left out), or the monthly amount when the charge is due that month but not invoiced yet. A negative difference is still owed. Most owed first.</p>
        </>
      ) : null}
      {set === "not-set-up" ? <DataTable def={notSetUpTable} snap={s} params={{ ...params, ...base }} basePath="/a/billing/reports" keep={["month", "set"]} empty="Every family has set up billing." render={{ monthly: (x) => money(x.b.monthlyCents), sent: (x) => (x.sent ? day(x.sent) : "Not sent") }} /> : null}
    </AdminShell>
  );
}

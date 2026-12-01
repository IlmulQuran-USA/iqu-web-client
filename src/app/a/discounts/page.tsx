import Link from "next/link";
import { ActionForm } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { money, month } from "@/components/admin/format";
import { Kpis, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { courseById } from "@/content/pricing";
import { toCsv } from "@/lib/admin/export";
import { fullFeeCents } from "@/lib/admin/ops";
import { discountStudentsTable } from "@/lib/admin/tables";
import { cn } from "@/lib/cn";

/*
 * /a/discounts: Zakat & discounts (live plugin P16–P19). The ledger: one row
 * per student per month of reduced fee, written once and never recalculated
 * (a fund change applies to new months only; owner answer 13). Views:
 *   ledger     month table per fund over a range, cards, the no-fund warning
 *   calculate  P17: preview the rows the daily job would add, then confirm
 *   no-fund    P18: reduced fees with no fund (they never reach the ledger)
 *   students   P19: everyone with a reduction, with filters and totals
 * Every export follows the visible range and filters.
 */

export const instant = false;
export const metadata = adminMeta("Zakat & discounts", "/a/discounts");

const VIEWS = [
  { key: "ledger", label: "Ledger" },
  { key: "students", label: "Students" },
  { key: "no-fund", label: "No fund" },
  { key: "calculate", label: "Calculate past discounts" },
] as const;

export default async function DiscountsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/discounts");
  const s = ctx.snap;
  const view = VIEWS.find((v) => v.key === params.view)?.key ?? "ledger";
  const year = s.anchor.slice(0, 4);
  const range = params.range ?? "year";
  const [from, to] =
    range === "last"
      ? [`${Number(year) - 1}-01`, `${Number(year) - 1}-12`]
      : range === "all"
        ? ["0000-00", "9999-99"]
        : range === "custom" && /^\d{4}-\d{2}$/.test(params.from ?? "") && /^\d{4}-\d{2}$/.test(params.to ?? "")
          ? [params.from!, params.to!]
          : [`${year}-01`, `${year}-12`];
  const rows = s.ledger.filter((l) => l.month >= from && l.month <= to);
  const months = [...new Set(rows.map((l) => l.month))].sort().reverse();
  const sumOf = (m: string, kind: "zakat" | "special") => rows.filter((l) => l.month === m && l.kind === kind).reduce((n, l) => n + l.amountCents, 0);
  const zakat = rows.filter((l) => l.kind === "zakat").reduce((n, l) => n + l.amountCents, 0);
  const special = rows.filter((l) => l.kind === "special").reduce((n, l) => n + l.amountCents, 0);
  const noFund = s.registrations.filter((r) => !r.archived && r.agreedFeeCents !== null && !r.agreedFeeFund && (r.agreedFeeCents === 0 || (fullFeeCents(r) ?? 0) > r.agreedFeeCents));
  const thisMonth = s.anchor.slice(0, 7);
  const toAdd = s.registrations.filter((r) => {
    if (r.agreedFeeCents === null || !r.agreedFeeFund) return false;
    if (s.ledger.some((l) => l.reference === r.reference && l.month === thisMonth)) return false;
    if (r.fundFrom && thisMonth < r.fundFrom) return false;
    const full = fullFeeCents(r);
    return full !== null && full > r.agreedFeeCents;
  });
  const csv = toCsv(["Month", "Zakat (USD)", "Special (USD)", "Total (USD)"], months.map((m) => [m, (sumOf(m, "zakat") / 100).toFixed(2), (sumOf(m, "special") / 100).toFixed(2), ((sumOf(m, "zakat") + sumOf(m, "special")) / 100).toFixed(2)]));
  const link = (patch: Record<string, string>) => `/a/discounts?${new URLSearchParams({ view, range, ...(params.from ? { from: params.from } : {}), ...(params.to ? { to: params.to } : {}), ...patch })}`;

  return (
    <AdminShell ctx={ctx} title="Zakat & discounts" current="/a/discounts">
      <PageHeader title="Zakat & discounts" lead="What each fund gave, month by month. Rows are written once and never recalculated: a fund change counts from the next month." />

      <nav aria-label="Views" className="mb-6">
        <ul className="flex flex-wrap gap-2">
          {VIEWS.map((v) => (
            <li key={v.key}>
              <Link href={`/a/discounts?view=${v.key}`} aria-current={view === v.key ? "true" : undefined} className={cn("inline-flex min-h-11 items-center gap-2 rounded-button border px-3 text-ui", view === v.key ? "border-accent-strong bg-tint font-medium text-ink" : "border-rule text-ink-body hov:bg-surface-2")}>
                {v.label}
                {v.key === "no-fund" && noFund.length ? <span className="tabular-nums text-danger">{noFund.length}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {noFund.length && view !== "no-fund" ? (
        <p className="mb-6 rounded-card bg-warning-tint px-4 py-3 text-ui text-ink">
          {noFund.length} reduced {noFund.length === 1 ? "fee has" : "fees have"} no fund, so {noFund.length === 1 ? "it is" : "they are"} not in the ledger. <Link href="/a/discounts?view=no-fund" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">See them</Link>.
        </p>
      ) : null}

      {view === "ledger" ? (
        <>
          <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
            <input type="hidden" name="view" value="ledger" />
            <label className="flex flex-col gap-1 text-ui font-medium text-ink">
              Period
              <select name="range" defaultValue={range} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink hov:border-ink">
                <option value="year">This year</option>
                <option value="last">Last year</option>
                <option value="all">All time</option>
                <option value="custom">Custom months</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-ui font-medium text-ink">
              From (month)
              <input type="month" name="from" defaultValue={params.from ?? ""} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink" />
            </label>
            <label className="flex flex-col gap-1 text-ui font-medium text-ink">
              To (month)
              <input type="month" name="to" defaultValue={params.to ?? ""} className="min-h-11 rounded-input border border-field-border bg-paper px-3 text-body text-ink" />
            </label>
            <button type="submit" className="inline-flex min-h-11 items-center rounded-button border border-ink-body px-4 text-ui font-medium text-ink hov:bg-ink/5">
              Show
            </button>
          </form>
          <Kpis
            items={[
              { label: "Zakat fund", value: money(zakat) },
              { label: "Special fund", value: money(special) },
              { label: "Total", value: money(zakat + special) },
              { label: "Students", value: new Set(rows.map((l) => l.reference)).size },
            ]}
          />
          <Panel
            title="By month"
            className="mt-6"
            actions={
              <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download={`iqu-ledger-${from}-${to}.csv`} className="inline-flex min-h-11 items-center rounded-button border border-rule px-3 text-ui text-ink hov:bg-surface-2">
                CSV
              </a>
            }
          >
            {months.length === 0 ? (
              <p className="text-body text-ink-body">No ledger rows in this period.</p>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-max text-left text-ui">
                  <caption className="sr-only">Discount given per month and fund</caption>
                  <thead className="text-ink-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">Month</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Zakat</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Special</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Total</th>
                      <th scope="col" className="py-2 text-right font-medium">Rows</th>
                    </tr>
                  </thead>
                  <tbody>
                    {months.map((m) => (
                      <tr key={m} className="border-t border-rule">
                        <th scope="row" className="py-2 pr-4 font-normal text-ink">{month(m)}</th>
                        <td className="py-2 pr-4 text-right tabular-nums">{money(sumOf(m, "zakat"))}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{money(sumOf(m, "special"))}</td>
                        <td className="py-2 pr-4 text-right tabular-nums text-ink">{money(sumOf(m, "zakat") + sumOf(m, "special"))}</td>
                        <td className="py-2 text-right tabular-nums">{rows.filter((l) => l.month === m).length}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-ink-body">
                      <th scope="row" className="py-2 pr-4 text-left font-medium text-ink">Total</th>
                      <td className="py-2 pr-4 text-right font-medium tabular-nums">{money(zakat)}</td>
                      <td className="py-2 pr-4 text-right font-medium tabular-nums">{money(special)}</td>
                      <td className="py-2 pr-4 text-right font-medium tabular-nums">{money(zakat + special)}</td>
                      <td className="py-2 text-right tabular-nums">{rows.length}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Panel>
          <p className="mt-3 text-ui text-ink-muted">
            <Link href={link({ view: "students" })} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Students</Link> lists everyone with a reduction and what each fund gave them.
          </p>
        </>
      ) : null}

      {view === "students" ? (
        <DataTable
          def={discountStudentsTable}
          snap={s}
          params={params}
          basePath="/a/discounts"
          keep={["view"]}
          rowHref={(r) => `/a/registrations/${r.reference}#tuition`}
          render={{
            course: (r) => (r.courseId ? courseById(r.courseId).label : "—"),
            fund: (r) => (r.agreedFeeFund ? <StatusChip status="fund" tone="info" label={r.agreedFeeFund === "zakat" ? "Zakat" : "Special"} /> : r.couponCode ? "Zakat (coupon)" : <StatusChip status="nofund" tone="warning" label="No fund" />),
            monthly: (r) => (r.agreedFeeCents === 0 ? "Scholarship" : money(r.agreedFeeCents ?? fullFeeCents(r))),
            total: (r) => money(s.ledger.filter((l) => l.reference === r.reference).reduce((n, l) => n + l.amountCents, 0)),
          }}
        />
      ) : null}

      {view === "no-fund" ? (
        <Panel title="Reduced fees with no fund">
          {noFund.length === 0 ? (
            <p className="text-body text-ink-body">Every reduced fee has a fund.</p>
          ) : (
            <ul className="divide-y divide-rule">
              {noFund.map((r) => (
                <li key={r.reference} className="flex flex-wrap items-center justify-between gap-3 py-3 text-ui">
                  <span>
                    <Link href={`/a/registrations/${r.reference}#tuition`} className="inline-flex min-h-11 items-center font-medium text-link underline-offset-2 hov:underline">
                      {r.firstName} {r.lastName}
                    </Link>{" "}
                    <span className="text-ink-muted">· {r.reference} · {r.courseId ? courseById(r.courseId).label : "no course"}</span>
                  </span>
                  <span className="text-ink-body">
                    {money(fullFeeCents(r))} → {r.agreedFeeCents === 0 ? "full scholarship" : money(r.agreedFeeCents)} · set the fund on the record
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      {view === "calculate" ? (
        <Panel title={`Calculate past discounts for ${month(thisMonth)}`}>
          <p className="mb-4 max-w-measure text-ui text-ink-body">The daily job writes one row per student with a reduced fee and a fund, for each month. This preview shows the rows it would add now. Months that already have a row are left as they are; nothing is recalculated.</p>
          {toAdd.length === 0 ? (
            <p className="text-body text-ink-body">Nothing to add: every reduced fee for {month(thisMonth)} is already in the ledger.</p>
          ) : (
            <>
              <ul className="mb-4 divide-y divide-rule text-ui">
                {toAdd.map((r) => (
                  <li key={r.reference} className="flex flex-wrap justify-between gap-3 py-2">
                    <span>
                      {r.firstName} {r.lastName} <span className="text-ink-muted">· {r.reference} · {r.agreedFeeFund === "zakat" ? "Zakat" : "Special"}</span>
                    </span>
                    <span className="tabular-nums">{money((fullFeeCents(r) ?? 0) - (r.agreedFeeCents ?? 0))}</span>
                  </li>
                ))}
              </ul>
              <p className="mb-4 text-ui text-ink">
                Total: <strong className="tabular-nums">{money(toAdd.reduce((n, r) => n + (fullFeeCents(r) ?? 0) - (r.agreedFeeCents ?? 0), 0))}</strong> in {toAdd.length} {toAdd.length === 1 ? "row" : "rows"}
              </p>
              <ActionForm hidden={{ k: "ledger.backfill" }} submit="Confirm and save" variant="primary" done="Rows added to the ledger." />
            </>
          )}
        </Panel>
      ) : null}
    </AdminShell>
  );
}

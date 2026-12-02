import { ActionForm } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { money, month, when } from "@/components/admin/format";
import { Bars, Kpis, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { donationKpis, donationMonths, donationsBy, monthOf } from "@/lib/admin/kpis";
import { donationsTable } from "@/lib/admin/tables";

/*
 * /a/donations (live plugin P21; owner answer 9): Zeffy donations, read
 * only, from the iqu_zeffy_payments records (live: a read-only signed
 * endpoint on WordPress). Six cards, the monthly chart with its
 * reconciliation table, six insight charts, and the table with a details
 * row per gift; filters, and an export that follows them (at most 5,000
 * rows). Sync now reads Zeffy again. There is no way to enter or change a
 * donation here; Zeffy's settings stay in WordPress.
 */

export const instant = false;
export const metadata = adminMeta("Donations", "/a/donations");

const METHOD = { card: "Card", ach: "Bank (ACH)", apple_pay: "Apple Pay", google_pay: "Google Pay" } as const;
const size = (c: number) => (c < 2500 ? "Under $25" : c < 10000 ? "$25 to $99" : c < 25000 ? "$100 to $249" : "$250 or more");

export default async function DonationsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/donations");
  const s = ctx.snap;
  const k = donationKpis(s);
  const months = donationMonths(s, 12);
  const synced = (new Date(s.now).getTime() - new Date(s.settings.lastDonationSync).getTime()) / 3_600_000 < 24;

  return (
    <AdminShell ctx={ctx} title="Donations" current="/a/donations">
      <PageHeader
        title="Donations"
        lead="Gifts through Zeffy, read only. Donations are entered and refunded in Zeffy, never here."
        actions={
          <span className="flex flex-wrap items-center gap-3">
            <StatusChip status={synced ? "success" : "warning"} tone={synced ? "success" : "warning"} label={`Last sync ${when(s.settings.lastDonationSync)}`} />
            <ActionForm hidden={{ k: "donations.sync" }} submit="Sync now" done={ctx.preview ? "Synced (preview: sample donations)." : "Synced."} variant="secondary" inline />
          </span>
        }
      />
      <Kpis
        items={[
          { label: "Net donations", value: money(k.net), note: "after refunds" },
          { label: `This month (${month(monthOf(s.now))})`, value: money(k.thisMonth) },
          { label: "Donations", value: k.count },
          { label: "Unique donors", value: k.donors },
          { label: "Recurring gifts", value: k.recurring },
          { label: "Average gift", value: money(k.average) },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Net per month">
          <Bars title="Net donations, last 12 months (USD)" rows={months.map((m) => ({ label: month(m.month), value: m.net }))} format={money} />
        </Panel>
        <Panel title="Reconciliation">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-max text-left text-ui">
              <caption className="sr-only">Gross, refunded and net per month</caption>
              <thead className="text-ink-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">Month</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">Gifts</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">Gross</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">Refunded</th>
                  <th scope="col" className="py-2 text-right font-medium">Net</th>
                </tr>
              </thead>
              <tbody>
                {months.slice().reverse().map((m) => (
                  <tr key={m.month} className="border-t border-rule">
                    <th scope="row" className="py-1.5 pr-4 font-normal text-ink">{month(m.month)}</th>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{m.count}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{money(m.gross)}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{m.refunded ? money(m.refunded) : "—"}</td>
                    <td className="py-1.5 text-right tabular-nums text-ink">{money(m.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="By campaign">
          <Bars title="Net by campaign (USD)" rows={donationsBy(s, (d) => d.campaign)} format={money} />
        </Panel>
        <Panel title="By method">
          <Bars title="Net by payment method (USD)" rows={donationsBy(s, (d) => METHOD[d.method])} format={money} />
        </Panel>
        <Panel title="One-time and recurring">
          <Bars title="Net by type (USD)" rows={donationsBy(s, (d) => (d.recurring === "monthly" ? "Monthly" : d.recurring === "yearly" ? "Yearly" : "One-time"))} format={money} />
        </Panel>
        <Panel title="Gift size">
          <Bars title="Net by gift size (USD)" rows={donationsBy(s, (d) => size(d.amountCents))} format={money} />
        </Panel>
        <Panel title="Organisations and tributes">
          <Bars title="Net by donor kind (USD)" rows={donationsBy(s, (d) => (d.org ? "Organisation" : d.tribute ? "In tribute" : "Individual"))} format={money} />
        </Panel>
        <Panel title="Gifts per month">
          <Bars title="Number of gifts, last 12 months" rows={months.map((m) => ({ label: month(m.month), value: m.count }))} />
        </Panel>
      </div>

      <section className="mt-8" aria-labelledby="donations-table">
        <h2 id="donations-table" className="mb-4 font-display text-heading-lg text-ink">
          All donations
        </h2>
        <DataTable
          def={donationsTable}
          snap={s}
          params={params}
          basePath="/a/donations"
          show={["date", "donor", "amount", "campaign", "method", "type", "status"]}
          empty="No donations yet."
          render={{
            date: (d) => when(d.at),
            donor: (d) => (
              <details className="max-w-72 whitespace-normal">
                <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-ink">{d.donor}</summary>
                <dl className="mt-1 space-y-0.5 pb-2 text-ui-xs text-ink-body">
                  <div>
                    <dt className="inline text-ink-muted">Email: </dt>
                    <dd className="inline">{d.email}</dd>
                  </div>
                  {d.org ? (
                    <div>
                      <dt className="inline text-ink-muted">Organisation: </dt>
                      <dd className="inline">{d.org}</dd>
                    </div>
                  ) : null}
                  {d.tribute ? (
                    <div>
                      <dt className="inline text-ink-muted">Tribute: </dt>
                      <dd className="inline">{d.tribute}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt className="inline text-ink-muted">Zeffy id: </dt>
                    <dd className="inline">{d.id}</dd>
                  </div>
                  <div>
                    <dt className="inline text-ink-muted">Receipt: </dt>
                    <dd className="inline">{d.receiptUrl ? <a href={d.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-link underline">open on Zeffy ↗</a> : ctx.preview ? "on Zeffy (none in the preview)" : "on Zeffy"}</dd>
                  </div>
                </dl>
              </details>
            ),
            amount: (d) => (
              <span>
                {money(d.amountCents - d.refundedCents)}
                {d.refundedCents ? <span className="block text-ui-xs text-ink-muted">of {money(d.amountCents)}, {money(d.refundedCents)} refunded</span> : null}
              </span>
            ),
            method: (d) => METHOD[d.method],
            type: (d) => (d.recurring ? `Recurring (${d.recurring})` : "One-time"),
            status: (d) => <StatusChip status={d.status} />,
          }}
        />
        <p className="mt-2 text-ui text-ink-muted">Exports hold at most 5,000 rows and follow the filters above.</p>
      </section>
    </AdminShell>
  );
}

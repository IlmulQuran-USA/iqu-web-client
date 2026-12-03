import Link from "next/link";
import { notFound } from "next/navigation";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { day, money } from "@/components/admin/format";
import { Facts, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { notInIqu } from "@/data/contracts/admin";
import { toCsv } from "@/lib/admin/export";

/*
 * /a/billing/payouts/[id] (live plugin P9 detail): one payout, line by line
 * (family, students, type, gross, Stripe fee, refunds, net), the totals,
 * and the two checks: gross − refunds − fees = net, and net = the payout
 * amount. A payout with no matching lines is flagged as a manual payout.
 * Export as CSV.
 */

export const instant = false;
export const metadata = adminMeta("Payout", "/a/billing/payouts");

export default async function PayoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await adminContext(`/a/billing/payouts/${id}`);
  const p = ctx.snap.payouts.find((x) => x.id === id);
  if (!p) notFound();
  const gross = p.lines.reduce((n, l) => n + l.grossCents, 0);
  const fees = p.lines.reduce((n, l) => n + l.feeCents, 0);
  const refunds = p.lines.reduce((n, l) => n + l.refundCents, 0);
  const net = gross - refunds - fees;
  const csv = toCsv(
    ["Family", "Students", "Type", "Gross (USD)", "Stripe fee (USD)", "Refunds (USD)", "Net (USD)"],
    p.lines.map((l) => [l.family ?? (notInIqu(l) ? `Not in IQU (${l.customer})` : ""), l.students, l.type, (l.grossCents / 100).toFixed(2), (l.feeCents / 100).toFixed(2), (l.refundCents / 100).toFixed(2), ((l.grossCents - l.feeCents - l.refundCents) / 100).toFixed(2)]),
  );
  const ok = (b: boolean) => <StatusChip status={b ? "success" : "failed"} tone={b ? "success" : "danger"} label={b ? "Matches" : "Does not match"} />;

  return (
    <AdminShell ctx={ctx} title={`Payout ${day(p.arrival)}`} current="/a/billing/payouts">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/billing/payouts" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Payouts
        </Link>{" "}
        / {day(p.arrival)}
      </nav>
      <PageHeader
        title={`Payout of ${money(p.amountCents)}`}
        lead={`Arrives ${day(p.arrival)} in ${p.bank}.`}
        actions={
          <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download={`iqu-payout-${p.arrival}.csv`} className="inline-flex min-h-11 items-center rounded-button border border-ink-body px-4 text-ui text-ink hov:bg-surface-2">
            Export CSV
          </a>
        }
      />
      <Facts
        columns={3}
        items={[
          ["Status", <StatusChip key="s" status={p.status} label={p.status === "in_transit" ? "In transit" : undefined} />],
          ["Gross", money(gross)],
          ["Refunds", money(refunds)],
          ["Stripe fees", money(fees)],
          ["Net", money(net)],
          ["Payout amount", money(p.amountCents)],
        ]}
      />
      <Panel title="Checks" className="mt-6">
        <ul className="space-y-2 text-ui text-ink-body">
          {/* The one real check: the transactions add up to what Stripe paid out. (Net is worked out from the lines, so it is shown, not "checked".) */}
          <li>Net of the transactions: {money(gross)} − {money(refunds)} refunds − {money(fees)} Stripe fees = {money(net)}</li>
          <li className="flex flex-wrap items-center gap-2">Net = payout amount ({money(net)} and {money(p.amountCents)}) {ok(net === p.amountCents)}</li>
        </ul>
        {p.lines.length === 0 ? <p className="mt-3 rounded-card bg-warning-tint px-4 py-3 text-ui text-ink">No transactions match this payout: it may be a manual payout made in Stripe.</p> : null}
      </Panel>
      <div className="mt-6 overflow-x-auto rounded-card border border-rule">
        <table className="w-full min-w-max text-left text-ui">
          <caption className="sr-only">Transactions in this payout</caption>
          <thead className="bg-surface-2 text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Family</th>
              <th scope="col" className="px-3 py-2 font-medium">Students</th>
              <th scope="col" className="px-3 py-2 font-medium">Type</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Gross</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Fee</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Refunds</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Net</th>
            </tr>
          </thead>
          <tbody>
            {p.lines.map((l, i) => (
              <tr key={i} className="border-t border-rule">
                <td className="px-3 py-2">
                  {notInIqu(l) ? (
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusChip status="not_in_iqu" tone="warning" label="Not in IQU" />
                      <code className="font-mono text-ui-xs text-ink-body">{l.customer}</code>
                    </span>
                  ) : (
                    (l.family ?? "—")
                  )}
                </td>
                <td className="px-3 py-2">{l.students || "—"}</td>
                <td className="px-3 py-2">{l.type}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(l.grossCents)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(l.feeCents)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{l.refundCents ? money(l.refundCents) : "—"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(l.grossCents - l.feeCents - l.refundCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

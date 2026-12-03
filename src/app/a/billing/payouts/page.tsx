import Link from "next/link";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { day, money, month, when } from "@/components/admin/format";
import { Kpis, PageHeader } from "@/components/admin/Panel";
import { payoutCards } from "@/lib/admin/kpis";
import { StatusChip } from "@/components/admin/StatusChip";
import { ButtonLink } from "@/components/ui/Button";

/*
 * /a/billing/payouts (live plugin P9): the three cards (paid out this month,
 * last month, next payout), then Stripe payouts to the bank, newest first,
 * three months at a time with Load more; Refresh reads them again (read only;
 * nothing is stored). Each opens its detail, where a line from a Stripe
 * customer with no IQU family shows "Not in IQU".
 */

export const instant = false;
export const metadata = adminMeta("Payouts", "/a/billing/payouts");

export default async function PayoutsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/billing/payouts");
  const s = ctx.snap;
  const months = Math.max(3, Number(params.months) || 3);
  const cutoff = new Date(new Date(`${s.anchor}T12:00:00Z`).getTime() - months * 30 * 86_400_000).toISOString().slice(0, 10);
  const shown = s.payouts.filter((p) => p.arrival >= cutoff);
  const more = s.payouts.length > shown.length;
  const cards = payoutCards(s);
  const payouts = (n: number) => `${n} ${n === 1 ? "payout" : "payouts"}`;

  return (
    <AdminShell ctx={ctx} title="Payouts" current="/a/billing/payouts">
      <PageHeader
        title="Payouts"
        lead={`Money Stripe sent to the bank, the last ${months} months. Read from Stripe; nothing is stored here.`}
        actions={
          <ButtonLink href={`/a/billing/payouts?months=${months}`} variant="ghost" prefetch={false}>
            Refresh
          </ButtonLink>
        }
      />
      <p className="mb-4 text-ui text-ink-muted">Last read {when(s.now)}{ctx.preview ? " · Preview: sample payouts, Stripe is not connected" : ""}</p>
      <div className="mb-6">
        <Kpis
          items={[
            { label: "Paid out this month", value: money(cards.thisMonth.cents), note: `${payouts(cards.thisMonth.count)} · ${month(cards.thisMonth.month)}` },
            { label: "Paid out last month", value: money(cards.lastMonth.cents), note: `${payouts(cards.lastMonth.count)} · ${month(cards.lastMonth.month)}` },
            { label: "Next payout", value: cards.next ? money(cards.next.amountCents) : "—", note: cards.next ? `Expected ${day(cards.next.arrival)}` : "None pending" },
          ]}
        />
      </div>
      <div className="relative overflow-x-auto rounded-card border border-rule">
        <table className="w-full min-w-max text-left text-ui">
          <caption className="sr-only">Payouts</caption>
          <thead className="bg-surface-2 text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Arrival</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Amount</th>
              <th scope="col" className="px-3 py-2 font-medium">Status</th>
              <th scope="col" className="px-3 py-2 font-medium">Bank</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Transactions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className="border-t border-rule">
                <td className="px-3 py-1">
                  <Link href={`/a/billing/payouts/${p.id}`} className="inline-flex min-h-11 items-center font-medium text-link underline-offset-2 hov:underline">
                    {day(p.arrival)}
                  </Link>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{money(p.amountCents)}</td>
                <td className="px-3 py-2">
                  <StatusChip status={p.status} label={p.status === "in_transit" ? "In transit" : undefined} />
                </td>
                <td className="px-3 py-2">{p.bank}</td>
                <td className="px-3 py-2 text-right tabular-nums">{p.lines.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 ? <p className="px-4 py-10 text-center text-body text-ink-body">No payouts in this period.</p> : null}
      </div>
      {more ? (
        <p className="mt-4">
          <Link href={`/a/billing/payouts?months=${months + 3}`} scroll={false} className="inline-flex min-h-11 items-center rounded-button border border-rule px-4 text-ui text-ink hov:bg-surface-2">
            Load more
          </Link>
        </p>
      ) : null}
    </AdminShell>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { site } from "@/content/site";
import { courseById } from "@/content/pricing";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { MoreLink, PreviewNote } from "@/components/family/ui";
import { Logo } from "@/components/layout/Logo";
import { PrintButton } from "@/components/portal/PrintButton";
import { dayText, helpText, monthLong, usd } from "@/lib/family/billing";

/*
 * /p/billing/receipts/[id]: IQU's own receipt for one tuition payment (owner,
 * 24 Nov 2026: IQU-branded receipts). The payment is looked up only in the
 * signed-in family's own account; anything else is a 404. Printable on one
 * page (the portal's top bar, side bar and tabs are hidden in print). A
 * failed payment has no receipt. This is a tuition receipt, not a donation
 * receipt.
 */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/p/billing/receipts/[id]">): Promise<Metadata> {
  const { id } = await params;
  return familyMeta("Receipt", `/p/billing/receipts/${id}`);
}

export default async function ReceiptPage({ params }: PageProps<"/p/billing/receipts/[id]">) {
  const { id } = await params;
  const ctx = await familyContext(`/p/billing/receipts/${id}`);
  const { view } = ctx;
  const payment = view.billing?.payments.find((p) => p.id === id);
  if (!payment || (payment.status !== "paid" && payment.status !== "refunded")) notFound();
  const lines = view.billing?.lines.filter((l) => l.monthlyCents > 0) ?? [];
  // Per-child lines when they add up to what was paid (the plan may have changed since): otherwise the total only.
  const itemised = lines.reduce((sum, l) => sum + l.monthlyCents, 0) === payment.amountCents;
  const refunded = payment.refundedCents ?? (payment.status === "refunded" ? payment.amountCents : 0);
  const number = `R-${payment.month.replace("-", "")}-${view.family.id.replace(/^f-/, "").toUpperCase()}`;
  const name = (sid: string) => view.children.find((c) => c.id === sid)?.firstName ?? "";

  return (
    <FamilyShell ctx={ctx} title="Receipt" current="/p/billing">
      <div className="max-w-form space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <MoreLink href="/p/billing">Back to billing</MoreLink>
          <PrintButton />
        </div>
        {ctx.preview ? <PreviewNote>Preview: a sample receipt with invented amounts.</PreviewNote> : null}

        <article aria-labelledby="receipt-title" className="rounded-card border border-rule p-6 sm:p-8 print:border-0 print:p-0">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
            <Logo />
            <div className="text-right text-ui text-ink-body">
              <p>{site.legalName}</p>
              <p>{site.address.line1}</p>
              <p>{site.address.line2}</p>
              <p>EIN {site.ein}</p>
            </div>
          </header>

          <h1 id="receipt-title" className="mt-6 font-display text-heading-xl font-medium text-ink">
            Tuition receipt
          </h1>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-ui">
            <div>
              <dt className="text-ink-muted">Receipt number</dt>
              <dd className="text-ink tabular-nums">{number}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Paid on</dt>
              <dd className="text-ink">{dayText(payment.on)}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Family</dt>
              <dd className="text-ink">{view.profile.guardianName}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">For</dt>
              <dd className="text-ink">Tuition, {monthLong(payment.month)}</dd>
            </div>
          </dl>

          <table className="mt-6 w-full text-left text-ui">
            <thead>
              <tr className="border-b border-ink text-ink-muted">
                <th scope="col" className="py-2 font-medium">
                  Description
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {itemised ? (
                lines.map((l) => (
                  <tr key={l.studentId} className="border-b border-rule">
                    <td className="py-2 pr-3 text-ink">
                      {name(l.studentId)} · {courseById(l.courseId).label}, {l.daysPerWeek} {l.daysPerWeek === 1 ? "day" : "days"} a week
                      {l.help && l.help.level !== "full" ? (
                        <span className="block text-ink-muted">
                          {helpText({ level: l.help.level, fund: l.help.fund })} (full fee {usd(l.fullCents)})
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 text-right align-top text-ink tabular-nums">{usd(l.monthlyCents)}</td>
                  </tr>
                ))
              ) : (
                <tr className="border-b border-rule">
                  <td className="py-2 pr-3 text-ink">Tuition, {monthLong(payment.month)}</td>
                  <td className="py-2 text-right text-ink tabular-nums">{usd(payment.amountCents)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="pt-3 text-left font-medium text-ink">
                  Total paid
                </th>
                <td className="pt-3 text-right font-medium text-ink tabular-nums">{usd(payment.amountCents)}</td>
              </tr>
              {refunded ? (
                <tr>
                  <th scope="row" className="pt-1 text-left font-normal text-ink-body">
                    Refunded
                  </th>
                  <td className="pt-1 text-right text-ink-body tabular-nums">−{usd(refunded)}</td>
                </tr>
              ) : null}
            </tfoot>
          </table>

          <p className="mt-6 text-ui text-ink-body">
            Thank you. JazakAllahu khayran for learning with us. Questions about this receipt: {site.email}
            {site.phone ? ` · ${site.phone.display}` : ""}.
          </p>
          <p className="mt-2 text-ui-sm text-ink-muted">
            {site.name} is the trading name of {site.legalName}, a {site.taxStatus}. This receipt is for tuition, not a donation.
          </p>
        </article>
      </div>
    </FamilyShell>
  );
}

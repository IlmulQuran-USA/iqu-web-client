import Link from "next/link";
import { billingFor } from "@/components/family/billing-state";
import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { BeingSetUp, Empty, MoreLink, PageHead } from "@/components/family/ui";
import { Button, ButtonLink } from "@/components/ui/Button";
import { monthLong, usd } from "@/lib/family/billing";

/*
 * Pay what is owed now, for the family (/p/billing/pay) and the adult learner
 * (/s/billing/pay) (Tuition & refunds §5: "You can pay at any time from your
 * private billing page"). Step 1 shows exactly what would be paid (each month
 * and the total) and with which method; "Pay" reaches the Stripe step, where
 * the page says it is being set up. Nothing is charged. With nothing owed, it
 * says so.
 */

export async function PayScreen({ area, sp }: { area: PortalArea; sp: Record<string, string | string[] | undefined> }) {
  const ctx = await portalContext(area, `/${area}/billing/pay`);
  const b = ctx.base;
  const { bill, q } = billingFor(ctx, sp.state);
  const back = { href: `${b}/billing${q}`, label: "Back to billing" };
  // What is owed: the unpaid months, or the one failed payment.
  const failed = bill?.history.find((h) => h.kind === "payment" && h.status === "failed");
  const due = bill?.owed.length ? bill.owed : failed && failed.kind === "payment" ? [{ month: failed.month, amountCents: failed.amountCents }] : [];
  const total = due.reduce((sum, d) => sum + d.amountCents, 0);

  return (
    <FamilyShell ctx={ctx} title="Pay now" current={`${b}/billing`}>
      <div className="max-w-form space-y-6">
        <PageHead title="Pay now" />
        {!due.length ? (
          <Empty action={<MoreLink href={back.href}>Back to billing</MoreLink>}>There is nothing to pay right now.</Empty>
        ) : sp.step === "secure" ? (
          <BeingSetUp title={`Pay ${usd(total)} online`} back={back}>
            Your next automatic try stays as planned, and classes continue as usual.
          </BeingSetUp>
        ) : (
          <form action={`${b}/billing/pay`} className="space-y-5">
            {q ? <input type="hidden" name="state" value={q.slice(7)} /> : null}
            <input type="hidden" name="step" value="secure" />
            <div className="rounded-card border border-rule p-5">
              <ul className="divide-y divide-rule text-body">
                {due.map((d) => (
                  <li key={d.month} className="flex justify-between gap-4 py-2 first:pt-0">
                    <span className="text-ink-body">Tuition for {monthLong(d.month)}</span>
                    <span className="text-ink tabular-nums">{usd(d.amountCents)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 flex justify-between gap-4 border-t-2 border-ink pt-3 font-medium text-ink">
                <span>Total</span>
                <span className="tabular-nums">{usd(total)}</span>
              </p>
              <p className="mt-3 text-ui text-ink-body">
                {bill?.method ? `With your ${bill.method.brand} ending ${bill.method.last4}, on Stripe’s secure page.` : "On Stripe’s secure page."}{" "}
                <Link href={`${b}/billing/payment-method${q}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
                  Use another method
                </Link>
              </p>
            </div>
            <p className="text-ui text-ink-body">
              If paying it all at once is difficult {ctx.area === "s" ? "for you" : "for your family"}, please talk to us first: in some cases our team can waive an earlier month.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="primary">
                Pay {usd(total)}
              </Button>
              <ButtonLink href={back.href} variant="ghost">
                Cancel
              </ButtonLink>
            </div>
          </form>
        )}
      </div>
    </FamilyShell>
  );
}

import { CreditCard, Landmark, LockKeyhole } from "lucide-react";
import { billingFor } from "@/components/family/billing-state";
import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { BeingSetUp, PageHead, StepCount } from "@/components/family/ui";
import { Button, ButtonLink } from "@/components/ui/Button";

/*
 * Change the card or bank account, for the family (/p/billing/payment-method)
 * and the adult learner (/s/billing/payment-method) (plan §4.2, §4.3:
 * Stripe's own page). Step 1: choose a card or a US bank account. Step 2:
 * what happens next, and "Continue to the secure page". Only then, at the
 * Stripe step itself, the page says it is being set up (owner rule 5).
 * Plain GET forms: works without JavaScript; nothing is sent or charged.
 */

const KINDS = {
  card: { label: "Debit or credit card", hint: "Visa, Mastercard, American Express, Discover", icon: CreditCard },
  bank: { label: "US bank account", hint: "Paid straight from your bank (ACH). Verification can take 1–2 working days.", icon: Landmark },
} as const;

export async function PaymentMethodScreen({ area, sp }: { area: PortalArea; sp: Record<string, string | string[] | undefined> }) {
  const ctx = await portalContext(area, `/${area}/billing/payment-method`);
  const b = ctx.base;
  const { bill, q } = billingFor(ctx, sp.state);
  const back = { href: `${b}/billing${q}`, label: "Back to billing" };
  const step = String(sp.step ?? "");
  const kind = String(sp.kind ?? "") as keyof typeof KINDS;
  const known = kind in KINDS;
  const keep = q ? <input type="hidden" name="state" value={q.slice(7)} /> : null;

  return (
    <FamilyShell ctx={ctx} title="Payment method" current={`${b}/billing`}>
      <div className="max-w-form space-y-6">
        <PageHead title={bill?.method ? "Update payment method" : "Add a payment method"} />

        {step === "secure" && known ? (
          <BeingSetUp title="The secure payment page" back={back}>
            {bill?.method ? `Your ${bill.method.brand} ending ${bill.method.last4} stays as your payment method.` : null}
          </BeingSetUp>
        ) : step === "review" && known ? (
          <form action={`${b}/billing/payment-method`} className="space-y-5">
            <StepCount step={2} of={2} />
            {keep}
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="step" value="secure" />
            <div className="rounded-card border border-rule p-5">
              <p className="flex items-center gap-2 font-medium text-ink">
                <LockKeyhole aria-hidden="true" strokeWidth={1.5} className="size-5 text-ink-muted" />
                {KINDS[kind].label}
              </p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-ui text-ink-body">
                <li>You add the {kind === "card" ? "card" : "bank account"} on Stripe’s secure page. We never see or store the full number.</li>
                <li>It replaces {bill?.method ? `your ${bill.method.brand} ending ${bill.method.last4}` : "nothing: this is your first payment method"}
                  {ctx.area === "s" ? " for your tuition." : " for every child on your family account."}
                </li>
                <li>Nothing is charged now. Your next payment stays on {bill?.nextCharge ? "the 1st, as always" : "the date agreed with you"}.</li>
              </ul>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="primary">
                Continue to the secure page
              </Button>
              <ButtonLink href={`${b}/billing/payment-method${q}`} variant="ghost">
                Back
              </ButtonLink>
            </div>
          </form>
        ) : (
          <form action={`${b}/billing/payment-method`} className="space-y-5">
            <StepCount step={1} of={2} />
            {keep}
            <input type="hidden" name="step" value="review" />
            {bill?.method ? (
              <p className="text-body text-ink-body">
                Now: <span className="font-medium text-ink">{bill.method.brand} ending {bill.method.last4}</span>
              </p>
            ) : null}
            <fieldset>
              <legend className="text-ui font-medium text-ink">How would you like to pay?</legend>
              <div className="mt-2 grid gap-3">
                {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k, i) => {
                  const Icon = KINDS[k].icon;
                  return (
                    <label key={k} className="flex cursor-pointer items-start gap-3 rounded-card border border-field-border p-4 hov:border-ink has-checked:border-2 has-checked:border-ink has-checked:p-3.75">
                      <input type="radio" name="kind" value={k} defaultChecked={known ? k === kind : i === 0} className="mt-1 size-5 accent-(--primary)" />
                      <span>
                        <span className="flex items-center gap-2 font-medium text-ink">
                          <Icon aria-hidden="true" strokeWidth={1.5} className="size-5 text-ink-muted" />
                          {KINDS[k].label}
                        </span>
                        <span className="mt-0.5 block text-ui text-ink-body">{KINDS[k].hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="primary">
                Continue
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

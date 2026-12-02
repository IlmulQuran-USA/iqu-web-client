import Link from "next/link";
import { billingFor } from "@/components/family/billing-state";
import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { BillingNoticeBox, Empty, MoreLink, PageHead, PreviewNote, ScholarshipCard, Section } from "@/components/family/ui";
import { ButtonLink } from "@/components/ui/Button";
import { dayText, helpText, monthLong, PREVIEW_LABEL, PREVIEW_STATES, usd } from "@/lib/family/billing";
import { cn } from "@/lib/cn";

/*
 * Billing, for the family (/p/billing) and the adult learner (/s/billing)
 * (spec §7D.3 and §7D.4 Billing; plan §4.2, §4.3; PRODUCT decisions 2 and 4,
 * K1). One line per paying child with the help with fees shown honestly; a
 * fully funded child (or learner) as a scholarship card (never a $0 line);
 * the family total; the next payment, always on a 1st, per child and in all;
 * the payment method; the history with IQU's own receipts; a failed payment
 * or unpaid months in plain words with what to do next (the Tuition &
 * refunds policy). Paying and changing the method run to their step, then
 * say it is being set up: nothing is sent or charged.
 */

const STATUS_TEXT = { paid: "Paid", failed: "Didn’t go through", refunded: "Refunded", open: "Due" } as const;

export async function BillingScreen({ area, stateParam }: { area: PortalArea; stateParam: string | string[] | undefined }) {
  const ctx = await portalContext(area, `/${area}/billing`);
  const { bill, state, q } = billingFor(ctx, stateParam);
  const self = ctx.area === "s";
  const b = ctx.base;

  return (
    <FamilyShell ctx={ctx} title="Billing" current={`${b}/billing`}>
      <div className="space-y-6">
        <PageHead
          title="Billing"
          lead={
            self
              ? "After the free first month, tuition is charged on the 1st of each month. Your place is never affected by cost."
              : "After the free first month, tuition is charged on the 1st of each month. No child’s place is ever affected by cost."
          }
        />

        {ctx.preview ? (
          <nav aria-label="Preview another billing state" className="space-y-2 print:hidden">
            <PreviewNote>Preview only: see this page in other billing states. {self ? "Students" : "Families"} never see this.</PreviewNote>
            <ul className="flex flex-wrap gap-2">
              {[["", "Your account"] as const, ...PREVIEW_STATES.map((s) => [s, PREVIEW_LABEL[s]] as const)].map(([key, label]) => (
                <li key={key || "own"}>
                  <Link
                    href={key ? `${b}/billing?state=${key}` : `${b}/billing`}
                    aria-current={(state ?? "") === key ? "page" : undefined}
                    className={cn("inline-flex min-h-11 items-center rounded-pill border px-4 text-ui font-medium", (state ?? "") === key ? "border-ink bg-tint text-ink" : "border-rule text-ink-body hov:border-ink")}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {!bill ? (
          <Empty action={<MoreLink href={`${b}/messages/new?topic=billing`}>Message our team</MoreLink>}>There is no billing on this account. The Weekend Ilm Program is free.</Empty>
        ) : (
          <>
            {bill.notice ? <BillingNoticeBox notice={{ ...bill.notice, actions: bill.notice.actions.map((a) => ({ ...a, href: a.href.startsWith(`${b}/billing`) ? `${a.href}${q}` : a.href })) }} /> : null}

            <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
              <div className="space-y-6 lg:col-span-7">
                <Section title={bill.allFunded ? (self ? "Your scholarship" : "Your children’s scholarships") : "Your monthly tuition"} id="plan">
                  <div className="space-y-4">
                    {bill.lines.length ? (
                      <ul className="divide-y divide-rule">
                        {bill.lines.map((l) => (
                          <li key={l.studentId} className="py-3 first:pt-0">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                              <p className="font-medium text-ink">{self ? l.course : l.name}</p>
                              <p className="font-medium text-ink tabular-nums">{usd(l.monthlyCents)} a month</p>
                            </div>
                            <p className="text-ui text-ink-body">
                              {self ? "" : `${l.course} · `}
                              {l.daysPerWeek} {l.daysPerWeek === 1 ? "day" : "days"} a week
                            </p>
                            {l.help ? (
                              <p className="mt-1 text-ui text-ink-body">
                                {helpText(l.help)}. The full fee is <span className="tabular-nums">{usd(l.fullCents)}</span>; you pay{" "}
                                <span className="font-medium text-ink tabular-nums">{usd(l.monthlyCents)}</span>.
                              </p>
                            ) : (
                              <p className="mt-1 text-ui text-ink-muted">The full published fee.</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {bill.scholarships.map((s) => (
                      <ScholarshipCard key={s.studentId} name={s.name} course={s.course} fund={s.fund} self={self} />
                    ))}
                    {bill.lines.length && !self ? (
                      <p className="flex flex-wrap items-baseline justify-between gap-x-4 border-t-2 border-ink pt-3">
                        <span className="font-medium text-ink">Family total</span>
                        <span className="font-display text-heading-md font-medium text-ink tabular-nums">{usd(bill.totalCents)} a month</span>
                      </p>
                    ) : null}
                    {bill.lines.length ? (
                      <p className="text-ui text-ink-muted">
                        {self
                          ? "If the fee is hard for you, you can ask for help at any time, in confidence."
                          : "Every child pays their own course fee: there is no sibling discount. If the fee is hard for your family, you can ask for help at any time, in confidence."}
                      </p>
                    ) : null}
                  </div>
                </Section>

                {!bill.allFunded ? (
                  <Section title="Payment history" id="history">
                    {bill.history.length ? (
                      <ul className="divide-y divide-rule">
                        {bill.history.map((h) =>
                          h.kind === "free" ? (
                            <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                              <span>
                                <span className="block font-medium text-ink">Free first month</span>
                                <span className="block text-ui text-ink-muted">
                                  {dayText(h.from)} to {dayText(h.to)}
                                </span>
                              </span>
                              <span className="text-ui text-ink-body">Nothing charged</span>
                            </li>
                          ) : (
                            <li key={h.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                              <span className="min-w-0">
                                <span className="block font-medium text-ink">{monthLong(h.month)}</span>
                                <span className="block text-ui text-ink-muted">
                                  {h.status === "failed"
                                    ? `Tried ${h.attempts === 1 ? "once" : `${h.attempts} times`}, last on ${dayText(h.on)}${h.failureReason ? ` · ${h.failureReason}` : ""}`
                                    : `${STATUS_TEXT[h.status]} on ${dayText(h.on)}`}
                                  {h.refundedCents && h.status !== "refunded" ? ` · ${usd(h.refundedCents)} refunded` : ""}
                                </span>
                              </span>
                              <span className="flex flex-wrap items-center gap-x-4">
                                <span className={cn("tabular-nums", h.status === "failed" ? "text-danger" : "text-ink")}>
                                  {usd(h.amountCents)}
                                  <span className="sr-only"> · {STATUS_TEXT[h.status]}</span>
                                  {h.status === "failed" ? <span aria-hidden="true" className="ml-2 rounded-chip bg-danger-tint px-2 py-0.5 text-ui-sm font-medium">Didn’t go through</span> : null}
                                  {h.status === "refunded" ? <span aria-hidden="true" className="ml-2 rounded-chip bg-surface px-2 py-0.5 text-ui-sm font-medium text-ink-body">Refunded</span> : null}
                                </span>
                                {h.status === "paid" || h.status === "refunded" ? <MoreLink href={`${b}/billing/receipts/${h.id}`}>Receipt</MoreLink> : null}
                              </span>
                            </li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <Empty>No payments yet. Your receipts show here after each payment.</Empty>
                    )}
                  </Section>
                ) : null}
              </div>

              <div className="space-y-6 lg:col-span-5">
                {!bill.allFunded ? (
                  <Section title="Next payment" id="next">
                    {bill.nextCharge ? (
                      <div className="space-y-3">
                        <p className="font-display text-heading-lg font-medium text-ink tabular-nums">
                          {usd(bill.nextCharge.totalCents)} <span className="font-sans text-body font-normal text-ink-body">on {dayText(bill.nextCharge.on)}</span>
                        </p>
                        <ul className="space-y-1 text-ui text-ink-body">
                          {bill.nextCharge.perChild.map((c) => (
                            <li key={c.studentId} className="flex justify-between gap-4">
                              <span>{self ? "Tuition" : c.name}</span>
                              <span className="tabular-nums">{usd(c.cents)}</span>
                            </li>
                          ))}
                          {bill.nextCharge.includesOwed ? (
                            <li className="flex justify-between gap-4">
                              <span>{monthLong(bill.owed[0].month)}, still unpaid</span>
                              <span className="tabular-nums">{usd(bill.owed[0].amountCents)}</span>
                            </li>
                          ) : null}
                        </ul>
                        <p className="text-ui text-ink-muted">
                          {bill.history.some((h) => h.kind === "payment") ? "" : "This is your first payment: we email you a reminder 7 days before. "}On your statement it shows as ILMULQURANUSA TUITION.
                        </p>
                      </div>
                    ) : (
                      <p className="text-ui text-ink-body">No payment is scheduled.</p>
                    )}
                  </Section>
                ) : null}

                {!bill.allFunded ? (
                  <Section title="Payment method" id="method">
                    {bill.method ? (
                      <p className="text-body text-ink">
                        {bill.method.brand} ending <span className="tabular-nums">{bill.method.last4}</span>
                      </p>
                    ) : (
                      <p className="text-body text-ink-body">No payment method yet.</p>
                    )}
                    <ButtonLink href={`${b}/billing/payment-method${q}`} variant="secondary" className="mt-4">
                      {bill.method ? "Update payment method" : "Add a payment method"}
                    </ButtonLink>
                  </Section>
                ) : null}

                <Section title="How billing works" id="how" tone="quiet">
                  <ul className="list-disc space-y-2 pl-5 text-ui text-ink-body">
                    <li>New students study their first month free. Nothing is charged during the free month.</li>
                    <li>After that, tuition is charged on the 1st of each month. Before your first payment we email you a reminder 7 days ahead.</li>
                    <li>If a payment doesn’t go through, it is tried again over the next days and classes continue while we sort it out together.</li>
                    <li>To pause or stop, tell us at least 7 days before the next 1st.</li>
                  </ul>
                  <div className="mt-2 flex flex-wrap gap-x-6">
                    <MoreLink href="/legal/refund">Tuition and refunds policy</MoreLink>
                    <MoreLink href={`${b}/messages/new?topic=billing`}>Ask about fees</MoreLink>
                  </div>
                </Section>
              </div>
            </div>
          </>
        )}
      </div>
    </FamilyShell>
  );
}

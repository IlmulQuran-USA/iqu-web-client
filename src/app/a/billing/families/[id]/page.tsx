import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionForm, Field, inputClass, ReasonFields } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { CopyMessageCard } from "@/components/admin/CopyMessageCard";
import { HomeworkHandIns } from "@/components/admin/HomeworkHandIns";
import { day, money, month, when, fundName } from "@/components/admin/format";
import { Facts, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { courseById } from "@/content/pricing";
import { emailBlockedReason, emailFactsFor, familyEmailFor } from "@/lib/admin/billing-emails";
import { MESSAGE_KINDS, messageKindFor, paymentMessage, whatsappHref, whatsappWarning } from "@/lib/admin/messages";
import { billingAdminGate, billingRuns, lastPaidLine, REFUND_REASONS, removeGuard, STOP_REASONS } from "@/lib/admin/ops";
import { ACTION_LABEL } from "@/lib/admin/tables";
import { confirmLinkClaims, linkSecret, signLink } from "@/lib/family/signed-link";

/*
 * /a/billing/families/[id]: the family page (live plugin P7). Header with
 * status, monthly total, next charge (always the 1st), payment method and
 * when the link went out; the message card (four kinds; Copy, Open in
 * WhatsApp, Mark as sent on WhatsApp); Send or resend the email, Reset the
 * link, Sync from Stripe; the students on this billing (one line per child,
 * no sibling discount; a fully funded child shows as a scholarship, never a
 * $0 line); unpaid earlier months with Waive; payment history with Refund;
 * the last 50 events. Waive and Refund are for the two billing admins only:
 * shown to everyone else disabled, with the reason. Every money action asks
 * for a reason and is logged. In the preview nothing is sent or charged.
 */

export const instant = false;
export const metadata = adminMeta("Family billing", "/a/billing");

const STATUS_TEXT: Record<string, string> = {
  not_sent: "Link not sent",
  link_sent: "Link sent",
  free_month: "Free first month",
  waiting_first_charge: "Waiting for first charge",
  active: "Active",
  past_due: "Payment failed",
  unpaid: "Unpaid",
  paused: "Paused",
  canceled: "Cancelled",
  review: "Needs review",
  bank_verification: "Bank verification",
  ending: "Ends at month end",
};

export default async function FamilyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await adminContext(`/a/billing/families/${id}`);
  const s = ctx.snap;
  const b = s.billing.find((x) => x.familyId === id);
  if (!b) notFound();
  const family = s.families.find((f) => f.id === id);
  const fa = s.familyAdmin.find((x) => x.familyId === id);
  const guardian = family?.guardianName ?? "Family";
  const regOf = (studentId: string) => s.registrations.find((r) => r.studentId === studentId || r.reference === studentId);
  const nameOf = (studentId: string) => {
    const st = s.students.find((x) => x.id === studentId);
    if (st) return `${st.firstName} ${st.lastName}`;
    const r = regOf(studentId);
    return r ? `${r.firstName} ${r.lastName}` : studentId;
  };
  const people = b.lines.map((l) => ({ id: l.studentId, firstName: nameOf(l.studentId).split(" ")[0] }));
  const phone = regOf(b.lines[0]?.studentId ?? "")?.whatsapp ?? "";
  const link = ctx.preview ? "[the family's secure payment link]" : "";
  // As live: the Zelle line follows the settings date whenever one is set (owner, 3 Dec 2026: editable as live).
  const zelleEnd = s.settings.zelleEndDate || null;
  const messages = MESSAGE_KINDS.map((m) => {
    const text = paymentMessage(m.kind, { family: { guardianName: guardian }, billing: b, students: people, link, firstCharge: b.nextChargeOn, zelleEnd });
    return { kind: m.kind, label: m.label, text, href: whatsappHref(phone, text) };
  });
  // The email Send email sends (live email_content: the kind that fits the status), shown before it goes (gap 8).
  const facts = emailFactsFor(s, id);
  const mail = facts ? familyEmailFor(facts) : null;
  const mailBlocked = emailBlockedReason(family?.email);
  const gate = billingAdminGate(ctx.viewer.roles);
  const runs = billingRuns(b);
  const stopped = ["ending", "paused", "canceled"].includes(b.status);
  const payments = b.payments.slice().sort((x, y) => y.on.localeCompare(x.on));
  const years = [...new Set(payments.map((p) => p.month.slice(0, 4)))];
  const owed = b.owedMonths.reduce((sum, m) => sum + m.amountCents, 0);
  const events = (fa?.events ?? []).slice(0, 50);
  // Batch 3: the family’s own messages (from /p/messages) and their Friday answers.
  const threads = s.threads
    .filter((t) => t.familyId === id)
    .sort((x, y) => (y.messages.at(-1)?.at ?? "").localeCompare(x.messages.at(-1)?.at ?? ""));
  const waiting = (t: (typeof threads)[number]) => t.messages.at(-1)?.from === "parent";
  const weeks = s.confirmations
    .filter((c) => c.familyId === id)
    .sort((x, y) => y.week.localeCompare(x.week))
    .slice(0, 6);
  // On the preview only: the family’s signed link for an unanswered week, to try the signed-out page.
  const secret = ctx.preview ? linkSecret() : null;
  const links = new Map<string, string>();
  if (secret) for (const c of weeks.filter((w) => !w.answer)) links.set(c.week, `/p/confirm/${c.week}?t=${await signLink(confirmLinkClaims(id, c.week), secret)}`);
  const trail = s.audit.filter((a) => a.entityId === id || b.payments.some((p) => p.id === a.entityId));

  return (
    <AdminShell ctx={ctx} title={guardian} current="/a/billing">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Student billing
        </Link>{" "}
        / {guardian}
      </nav>

      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-display-md font-medium text-ink">{guardian}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-ui text-ink-muted">
            <StatusChip status={b.status} label={STATUS_TEXT[b.status]} />
            {fa?.linkOutdated ? <StatusChip status="link" tone="warning" label="Link outdated: resend" /> : null}
            <span>{family?.email}</span>
            {family?.city ? <span>· {family.city}, {family.region}</span> : null}
          </p>
        </div>
        <span className="inline-flex flex-col items-end gap-1 text-ui text-ink-muted">
          <span aria-disabled="true" className="inline-flex min-h-11 cursor-not-allowed items-center rounded-button border border-rule px-4 text-ink-muted">
            View in Stripe
          </span>
          {ctx.preview ? <span>Stripe is not connected in the preview.</span> : null}
        </span>
      </header>

      <Facts
        columns={3}
        items={[
          ["Monthly total", <strong key="m" className="tabular-nums">{money(b.monthlyCents)}</strong>],
          ["Next charge", b.nextChargeOn ? day(b.nextChargeOn) : "None"],
          ["Billing day", "1st of each month"],
          ["Paying from", b.method ? `${b.method.brand} ending ${b.method.last4}` : "No payment method yet"],
          ["Link emailed", when(fa?.linkEmailedAt)],
          ["Marked as sent on WhatsApp", when(fa?.linkWhatsappAt)],
        ]}
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-6">
          {fa?.alerts.filter((a) => !a.reviewed).map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-warning-tint p-4 text-ui">
              <span className="text-ink">{a.kind === "amount_mismatch" ? "The amount in Stripe does not match the fees here. Check the lines below, then mark as reviewed." : "Two subscriptions exist for this family."}</span>
              <ActionForm hidden={{ k: "fam.reviewed", familyId: id, alertId: a.id }} submit="Mark as reviewed" done="Marked as reviewed." inline />
            </div>
          ))}

          <Panel title="Students on this billing" id="students">
            <ul className="divide-y divide-rule">
              {b.lines.map((l) => {
                const r = regOf(l.studentId);
                const scholarship = l.monthlyCents === 0;
                return (
                  <li key={l.studentId} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-body font-medium text-ink">
                        {r ? (
                          <Link href={`/a/registrations/${r.reference}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                            {nameOf(l.studentId)}
                          </Link>
                        ) : (
                          nameOf(l.studentId)
                        )}
                      </p>
                      <p className="text-ui text-ink-body">
                        {courseById(l.courseId).label} · {l.daysPerWeek} days a week · published {money(l.fullCents)}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-2">
                        {scholarship ? (
                          <StatusChip status="scholarship" tone="info" label={`Full scholarship · ${fundName(l.help?.fund)}`} />
                        ) : l.help ? (
                          <StatusChip status="agreed" tone="info" label={`Help with fees ${l.help.level === "full" ? "full" : `${l.help.level}%`} · ${fundName(l.help.fund)}`} />
                        ) : null}
                        {l.help && !l.help.fund ? <StatusChip status="nofund" tone="warning" label="No fund: set one on the record" /> : null}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-body tabular-nums text-ink">{scholarship ? "Scholarship" : `${money(l.monthlyCents)} a month`}</span>
                      <span className="flex flex-wrap justify-end gap-1">
                        {l.help ? (
                          <ActionDialog trigger="End scholarship" triggerVariant="ghost" title={`End help with fees for ${nameOf(l.studentId)}?`} description="From the next 1st this student pays the published fee. Past ledger months are not changed." hidden={{ k: "fam.billing", familyId: id, action: "end_scholarship", studentId: l.studentId, done: "Help with fees ended from the next 1st." }} submit="End scholarship">
                            <ReasonFields codes={STOP_REASONS} />
                          </ActionDialog>
                        ) : null}
                        <ActionDialog
                          trigger="Remove"
                          triggerVariant="ghost"
                          title={`Remove ${nameOf(l.studentId)} from this billing?`}
                          description={
                            lastPaidLine(b, l.studentId)
                              ? `${nameOf(l.studentId)} is the last student billed: removing them stops billing for the whole family (Stop billing).`
                              : "Their line comes off the family's monthly payment with no proration: the period already paid is not changed, and the next charge leaves them out. The other students are not changed."
                          }
                          disabledReason={removeGuard(b) ?? undefined}
                          hidden={{ k: "fam.billing", familyId: id, action: "remove", studentId: l.studentId, done: "Removed from the family's billing." }} submit="Remove student" danger>
                          <ReasonFields codes={STOP_REASONS} />
                        </ActionDialog>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-ui text-ink-muted">At most 6 students on one family billing. Add a sibling from their enrollment record (Add to family billing). No sibling discount.</p>
          </Panel>

          <Panel title="Unpaid earlier months" id="arrears">
            {b.owedMonths.length === 0 ? (
              <p className="text-body text-ink-body">Nothing is owed from earlier months.</p>
            ) : (
              <>
                <p className="mb-3 text-body text-ink">
                  Owed: <strong className="tabular-nums">{money(owed)}</strong>
                </p>
                <ul className="divide-y divide-rule">
                  {b.owedMonths.map((m) => (
                    <li key={m.month} className="flex flex-wrap items-center justify-between gap-3 py-2">
                      <span className="text-ui text-ink">
                        {month(m.month)} · <span className="tabular-nums">{money(m.amountCents)}</span>
                      </span>
                      <ActionDialog trigger="Waive" triggerVariant="ghost" title={`Waive ${month(m.month)}?`} description={`The family no longer owes ${money(m.amountCents)} for ${month(m.month)}. This is logged with your reason.`} hidden={{ k: "fam.waive", familyId: id, month: m.month, done: "Month waived." }} submit="Waive month" disabledReason={gate ?? undefined}>
                        <ReasonFields codes={["Hardship", "Class not held", "Charged by mistake", "Other"]} />
                      </ActionDialog>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>

          <Panel title="Payment history" id="payments">
            {payments.length === 0 ? (
              <p className="text-body text-ink-body">No payments yet.</p>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-max text-left text-ui">
                  <caption className="sr-only">Payment history</caption>
                  <thead className="text-ink-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">Date</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Month</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Amount</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Attempts</th>
                      <th scope="col" className="py-2"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => {
                      const left = p.amountCents - (p.refundedCents ?? 0);
                      return (
                        <tr key={p.id} className="border-t border-rule align-top">
                          <td className="py-2 pr-4">{day(p.on)}</td>
                          <td className="py-2 pr-4">{month(p.month)}</td>
                          <td className="py-2 pr-4 text-right tabular-nums">
                            {money(p.amountCents)}
                            {p.refundedCents && p.status !== "refunded" ? <span className="block text-ui-xs text-ink-muted">refunded {money(p.refundedCents)}</span> : null}
                          </td>
                          <td className="py-2 pr-4">
                            <StatusChip status={p.status} label={p.status === "failed" ? "Failed" : undefined} />
                            {p.failureReason ? <span className="block max-w-56 whitespace-normal text-ui-xs text-ink-muted">{p.failureReason}</span> : null}
                          </td>
                          <td className="py-2 pr-4 tabular-nums">{p.attempts}</td>
                          <td className="py-1">
                            {p.status === "paid" && left > 0 ? (
                              <ActionDialog
                                trigger="Refund"
                                triggerVariant="ghost"
                                title={`Refund ${month(p.month)}`}
                                description={`Paid ${money(p.amountCents)} on ${day(p.on)}; up to ${money(left)} can be refunded.${ctx.preview ? " In the preview nothing is refunded." : ""}`}
                                hidden={{ k: "fam.refund", familyId: id, paymentId: p.id, done: "Refund recorded. Preview: nothing was refunded." }}
                                submit="Refund"
                                danger
                                disabledReason={gate ?? undefined}
                              >
                                <Field label="Amount (USD)" className="max-w-48">
                                  <input name="amount" inputMode="decimal" defaultValue={(left / 100).toFixed(2)} className={inputClass} />
                                </Field>
                                <ReasonFields codes={REFUND_REASONS} />
                              </ActionDialog>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    {years.map((y) => (
                      <tr key={y} className="border-t border-rule">
                        <th scope="row" colSpan={2} className="py-2 pr-4 text-left font-medium text-ink">
                          {y} paid, net of refunds
                        </th>
                        <td className="py-2 pr-4 text-right font-medium tabular-nums text-ink">{money(payments.filter((p) => p.month.startsWith(y) && p.status !== "failed").reduce((sum, p) => sum + p.amountCents - (p.refundedCents ?? (p.status === "refunded" ? p.amountCents : 0)), 0))}</td>
                        <td colSpan={3} />
                      </tr>
                    ))}
                  </tfoot>
                </table>
              </div>
            )}
            <p className="mt-3 text-ui text-ink-muted">Receipts open on Stripe once it is connected.</p>
          </Panel>

          <Panel title="Billing">
            <div className="flex flex-wrap gap-2">
              {runs ? (
                <ActionDialog trigger="Stop billing" title="Stop this family's billing?" description="Billing ends at the end of this month; nothing more is charged after that. You can resume it later." hidden={{ k: "fam.billing", familyId: id, action: "stop", done: "Billing stops at the end of the month." }} submit="Stop billing" danger>
                  <ReasonFields codes={STOP_REASONS} />
                </ActionDialog>
              ) : null}
              {stopped ? (
                <ActionDialog trigger="Resume billing" title="Resume this family's billing?" description="Charges start again on the next 1st." hidden={{ k: "fam.billing", familyId: id, action: "resume", done: "Billing resumes on the next 1st." }} submit="Resume billing">
                  <ReasonFields />
                </ActionDialog>
              ) : null}
              {runs ? (
                <ActionDialog trigger="Cancel enrollment" triggerVariant="ghost" title="Cancel the enrollment and billing?" description="Every monthly enrollment in this family is cancelled and nothing more is charged." hidden={{ k: "fam.billing", familyId: id, action: "cancel", done: "Enrollment and billing cancelled." }} submit="Cancel enrollment" danger>
                  <ReasonFields codes={STOP_REASONS} />
                </ActionDialog>
              ) : null}
              {!runs && !stopped ? <p className="text-ui text-ink-muted">Billing has not started yet: send the payment link first.</p> : null}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Message to the family" id="message">
            <CopyMessageCard options={messages} initial={messageKindFor(b)} familyId={id} preview={ctx.preview} warning={whatsappWarning(phone)} />
          </Panel>
          <Panel title="Messages from this family" id="family-messages">
            {threads.length === 0 ? (
              <p className="text-ui text-ink-muted">No messages yet.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {threads.map((t) => (
                  <li key={t.id}>
                    <Link href={`/a/messages?thread=${t.id}`} className="block min-h-11 py-2 text-ui hov:bg-surface-2">
                      <span className="block font-medium text-ink">{t.subject}</span>
                      <span className="block text-ui-xs text-ink-muted">
                        {when(t.messages.at(-1)?.at)} · {waiting(t) ? "Waiting for our reply" : "Answered"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {s.homework.some((h) => h.familyId === id) || s.students.some((st) => st.familyId === id && st.status !== "archived") ? (
            <Panel title="Homework handed in" id="homework">
              <HomeworkHandIns snap={s} familyId={id} preview={ctx.preview} />
            </Panel>
          ) : null}
          <Panel title="Weekly confirmations" id="weeks">
            {weeks.length === 0 ? (
              <p className="text-ui text-ink-muted">No weeks to confirm yet.</p>
            ) : (
              <ul className="space-y-3 text-ui">
                {weeks.map((c) => (
                  <li key={c.week} className="text-ink-body">
                    <span className="block text-ui-xs text-ink-muted">
                      {day(c.from)} to {day(c.to)}
                    </span>
                    {c.answer ? (
                      <StatusChip status={c.answer.ok ? "confirmed" : "disputed"} tone={c.answer.ok ? "success" : "warning"} label={c.answer.ok ? "Confirmed" : "Something was wrong"} />
                    ) : (
                      <span>No answer yet</span>
                    )}
                    {c.answer?.comment ? <span className="mt-1 block text-ink">“{c.answer.comment}”</span> : null}
                    {links.get(c.week) ? (
                      <Link href={links.get(c.week) as string} className="mt-1 flex min-h-11 items-center text-link underline underline-offset-2">
                        Open the family’s link (preview)
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Payment link">
            <div className="flex flex-col items-start gap-3">
              {mail ? (
                <div className="w-full min-w-0 text-ui">
                  <p className="text-ink-muted">The email that goes out now</p>
                  <p className="font-medium text-ink">{mail.subject}</p>
                  <details className="mt-1">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-link underline underline-offset-2">Read the email</summary>
                    <pre className="mt-2 max-h-80 overflow-y-auto rounded-input bg-surface-2 p-3 font-sans text-ui whitespace-pre-wrap text-ink">{mail.text}</pre>
                  </details>
                </div>
              ) : null}
              <ActionForm hidden={{ k: "fam.link", familyId: id, channel: "email" }} submit={fa?.linkEmailedAt ? "Resend email" : "Send email"} done="Email recorded. Preview: nothing was sent." variant="secondary" disabled={Boolean(mailBlocked)} />
              {mailBlocked ? <p className="text-ui text-ink-muted">{mailBlocked} Send the message on WhatsApp instead.</p> : null}
              <ActionDialog trigger="Reset link" triggerVariant="ghost" title="Reset the payment link?" description="The old link stops working. Send the new one by email or WhatsApp." hidden={{ k: "fam.reset", familyId: id, done: "Link reset. Send the new link." }} submit="Reset link" />
              <ActionForm hidden={{ k: "fam.sync", familyId: id }} submit="Sync from Stripe" done="Synced (preview: sample data)." variant="ghost" />
            </div>
          </Panel>
          <Panel title="Activity">
            {events.length === 0 ? (
              <p className="text-ui text-ink-muted">No activity yet.</p>
            ) : (
              <ol className="space-y-2 text-ui">
                {events.map((e, i) => (
                  <li key={`${e.at}-${i}`} className="text-ink-body">
                    <span className="block text-ui-xs text-ink-muted">{when(e.at)}</span>
                    {e.text}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
          <Panel title="Audit trail">
            {trail.length === 0 ? (
              <p className="text-ui text-ink-muted">No changes recorded.</p>
            ) : (
              <ul className="space-y-2 text-ui text-ink-body">
                {trail.map((a) => (
                  <li key={a.id}>
                    <span className="block text-ui-xs text-ink-muted">{when(a.at)} · {a.actor}</span>
                    {ACTION_LABEL[a.action] ?? a.action}
                    {a.after ? ` → ${a.after}` : ""}
                    {a.amountCents !== null ? ` · ${money(a.amountCents)}` : ""}
                    {a.reason ? ` (${a.reason})` : ""}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </AdminShell>
  );
}

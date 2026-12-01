import Link from "next/link";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { Field, inputClass, ReasonFields } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { money, fundName } from "@/components/admin/format";
import { Kpis, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { courseById } from "@/content/pricing";
import type { RegistrationRecord } from "@/data";
import { fullFeeCents } from "@/lib/admin/ops";

/*
 * /a/scholarships: the help-with-fees queue (spec §7D.6). Each request shows
 * the family's own words (private, admin only), the course and the published
 * fee. Approve sets the agreed fee and its fund (Zakat or Special, required)
 * from the next 1st, then the payment link is sent from the family page.
 * Decline needs a reason. Both are logged. No sibling discount (D1).
 */

export const instant = false;
export const metadata = adminMeta("Scholarships", "/a/scholarships");

const pending = (r: RegistrationRecord) => r.reviewReasons.some((x) => !x.resolvedAt && (x.reason === "help" || x.reason === "aid_request"));
const levelText = (l: RegistrationRecord["helpRequest"]) => (l ? (l.level === "full" ? "Full scholarship" : `${l.level}% off`) : "—");

export default async function ScholarshipsPage() {
  const ctx = await adminContext("/a/scholarships");
  const s = ctx.snap;
  const asked = s.registrations.filter((r) => r.helpRequest && !r.archived);
  const open = asked.filter(pending);
  const decided = asked.filter((r) => !pending(r));
  const full = s.registrations.filter((r) => r.agreedFeeCents === 0 && !r.archived);
  const reduced = s.registrations.filter((r) => (r.agreedFeeCents ?? 0) > 0 && !r.archived);

  return (
    <AdminShell ctx={ctx} title="Scholarships" current="/a/scholarships">
      <PageHeader title="Scholarships" lead="Requests for help with fees. Approving sets the agreed fee and its fund from the next 1st; decide with care, the family's note is private." />
      <Kpis
        items={[
          { label: "Waiting for a decision", value: open.length },
          { label: "Full scholarships", value: full.length },
          { label: "Reduced fees", value: reduced.length },
          { label: "Reduced, no fund", value: reduced.filter((r) => !r.agreedFeeFund).length, note: "Every reduction needs a fund", tone: reduced.some((r) => !r.agreedFeeFund) ? "danger" : undefined },
        ]}
      />

      <Panel title="Waiting for a decision" className="mt-6">
        {open.length === 0 ? (
          <p className="text-body text-ink-body">No requests wait for a decision.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {open.map((r) => {
              const fee = fullFeeCents(r);
              const family = s.families.find((f) => f.id === r.familyId);
              return (
                <li key={r.reference} className="flex flex-wrap items-start justify-between gap-4 py-4">
                  <div className="min-w-0 space-y-1">
                    <p className="text-body font-medium text-ink">
                      <Link href={`/a/registrations/${r.reference}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                        {r.firstName} {r.lastName}
                      </Link>{" "}
                      <span className="text-ui text-ink-muted">· {r.reference} · {family?.guardianName ?? r.guardianName ?? "Adult learner"}</span>
                    </p>
                    <p className="text-ui text-ink-body">
                      {r.courseId ? courseById(r.courseId).label : "Course missing"} · {r.daysPerWeek} days a week · published fee {money(fee)}
                    </p>
                    <p className="flex flex-wrap items-center gap-2 text-ui">
                      <StatusChip status="help" tone="warning" label={`Asked: ${levelText(r.helpRequest)}`} />
                      {r.helpRequest?.note ? <span className="text-ink-body">&ldquo;{r.helpRequest.note}&rdquo;</span> : <span className="text-ink-muted">No note given.</span>}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ActionDialog
                      trigger="Approve"
                      title={`Approve help for ${r.firstName}`}
                      description={`From the next 1st. The published fee is ${money(fee)} a month. A reduced fee always has a fund.`}
                      hidden={{ k: "scholarship", ref: r.reference, decision: "approve", done: "Approved. Send the payment link from the family page." }}
                      submit="Approve"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Help with fees">
                          <select name="level" defaultValue={String(r.helpRequest?.level ?? 30)} className={inputClass}>
                            <option value="30">30% off</option>
                            <option value="45">45% off</option>
                            <option value="50">50% off</option>
                            <option value="full">Full scholarship</option>
                          </select>
                        </Field>
                        <Field label="Fund">
                          <select name="fund" defaultValue="zakat" className={inputClass}>
                            <option value="zakat">Zakat</option>
                            <option value="special">Special</option>
                          </select>
                        </Field>
                      </div>
                      <ReasonFields />
                    </ActionDialog>
                    <ActionDialog trigger="Decline" triggerVariant="ghost" title={`Decline help for ${r.firstName}?`} description="The family keeps the published fee. Say why; it is logged." hidden={{ k: "scholarship", ref: r.reference, decision: "decline", done: "Declined." }} submit="Decline" danger>
                      <ReasonFields />
                    </ActionDialog>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Decided" className="mt-6">
        {decided.length === 0 ? (
          <p className="text-body text-ink-body">No decisions yet.</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-max text-left text-ui">
              <caption className="sr-only">Decided requests</caption>
              <thead className="text-ink-muted">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">Student</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Asked</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Now</th>
                  <th scope="col" className="py-2 pr-4 text-right font-medium">Monthly</th>
                  <th scope="col" className="py-2 font-medium">Family billing</th>
                </tr>
              </thead>
              <tbody>
                {decided.map((r) => (
                  <tr key={r.reference} className="border-t border-rule">
                    <td className="py-2 pr-4">
                      <Link href={`/a/registrations/${r.reference}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                        {r.firstName} {r.lastName}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{levelText(r.helpRequest)}</td>
                    <td className="py-2 pr-4">
                      {r.agreedFeeCents === 0 ? (
                        <StatusChip status="scholarship" tone="info" label={`Full scholarship · ${fundName(r.agreedFeeFund)}`} />
                      ) : r.agreedFeeCents !== null ? (
                        <StatusChip status="agreed" tone="info" label={`Agreed fee · ${fundName(r.agreedFeeFund)}`} />
                      ) : (
                        <StatusChip status="declined" label="Published fee" />
                      )}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">{r.agreedFeeCents === 0 ? "Scholarship" : money(r.agreedFeeCents ?? fullFeeCents(r))}</td>
                    <td className="py-2">
                      {r.familyId ? (
                        <Link href={`/a/billing/families/${r.familyId}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
                          Open family
                        </Link>
                      ) : (
                        "Not set up"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </AdminShell>
  );
}

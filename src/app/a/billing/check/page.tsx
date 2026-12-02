import Link from "next/link";
import { ActionForm, Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, type SearchParams } from "@/components/admin/AdminPage";
import { day, money, fundName } from "@/components/admin/format";
import { Facts, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { courseById } from "@/content/pricing";
import { billingOf, fullFeeCents, nextMonth } from "@/lib/admin/ops";

/*
 * /a/billing/check?ref=…: check and send (live plugin P6). Per student: the
 * course and days (or "choose a course first"), the published fee, the
 * reduction and its fund, the monthly amount, the admin note; whether the
 * students share a family ("Same family?") and any likely sibling under
 * another email. The first charge is a coming 1st. Create billing and send
 * the email, or create it and copy the WhatsApp message instead. A family
 * where every child is fully funded gets no billing: a scholarship, never a
 * $0 subscription.
 */

export const instant = false;
export const metadata = adminMeta("Check and send", "/a/billing/check");

export default async function CheckPage({ searchParams }: SearchParams) {
  const raw = await searchParams;
  const refs = [...new Set((Array.isArray(raw.ref) ? raw.ref : raw.ref ? [raw.ref] : []).map(String))];
  const ctx = await adminContext("/a/billing/check");
  const s = ctx.snap;
  const regs = refs.map((ref) => s.registrations.find((r) => r.reference === ref)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  const emails = new Set(regs.map((r) => r.email.toLowerCase()));
  const first = `${nextMonth(s.now)}-01`;
  const second = `${nextMonth(first)}-01`;
  const allScholarship = regs.length > 0 && regs.every((r) => r.agreedFeeCents === 0);
  const missing = regs.filter((r) => !r.courseId);
  const total = regs.reduce((sum, r) => sum + (r.agreedFeeCents ?? fullFeeCents(r) ?? 0), 0);
  const siblings = s.registrations.filter((x) => x.program === "monthly" && !x.archived && !refs.includes(x.reference) && regs.some((r) => r.lastName === x.lastName && r.guardianName && r.guardianName === x.guardianName && r.email.toLowerCase() !== x.email.toLowerCase()));
  const existing = regs.map((r) => billingOf(s, r.familyId)).find(Boolean);

  return (
    <AdminShell ctx={ctx} title="Check and send" current="/a/billing">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Student billing
        </Link>{" "}
        / Check and send
      </nav>
      <PageHeader title="Check and send" lead="Check each student's course, fee and help with fees before the family's payment link goes out." />

      {regs.length === 0 ? (
        <Panel title="No student chosen">
          <p className="text-body text-ink-body">
            Open this from <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Student billing</Link> with Send link.
          </p>
        </Panel>
      ) : (
        <div className="space-y-6">
          {regs.map((r) => {
            const full = fullFeeCents(r);
            return (
              <Panel key={r.reference} title={`${r.firstName} ${r.lastName}`} actions={<Link href={`/a/registrations/${r.reference}#tuition`} className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2">Open record</Link>}>
                <Facts
                  columns={3}
                  items={[
                    ["Course and days", r.courseId ? `${courseById(r.courseId).label} · ${r.daysPerWeek} days a week` : <StatusChip key="c" status="needs_course" label="Choose a course first" />],
                    ["Published fee", money(full)],
                    ["Reduction", r.agreedFeeCents === 0 ? "Full scholarship" : r.agreedFeeCents !== null && full !== null ? `${money(full - r.agreedFeeCents)} (${fundName(r.agreedFeeFund)})` : r.couponCode ? `Coupon ${r.couponCode}` : "None"],
                    ["Monthly", r.agreedFeeCents === 0 ? "No charge (scholarship)" : money(r.agreedFeeCents ?? full)],
                    ["Billing email", r.email],
                    ["Notes", r.adminNote || "—"],
                  ]}
                />
              </Panel>
            );
          })}

          <Panel title="Family">
            <div className="space-y-3 text-ui text-ink-body">
              <p>
                Same family? {emails.size === 1 ? (regs.length > 1 ? "Yes: one billing email, one subscription, one line per child (no sibling discount)." : "One student.") : <strong className="text-danger">No: these students use {emails.size} different emails. Send them separately, or fix the email first.</strong>}
              </p>
              {existing ? <p>This family already has billing ({existing.status.replace(/_/g, " ")}); the link updates it.</p> : null}
              {siblings.length ? (
                <p className="rounded-card bg-warning-tint px-4 py-3 text-ink">
                  Possible sibling under another email: {siblings.map((x) => `${x.firstName} ${x.lastName} (${x.reference}, ${x.email})`).join("; ")}. Add them to one family billing from their record if they are one family.
                </p>
              ) : null}
              <p className="text-ink">
                Monthly total: <strong className="tabular-nums">{money(total)}</strong>
              </p>
            </div>
          </Panel>

          <Panel title="Create billing">
            {allScholarship ? (
              <p className="text-body text-ink-body">Every student here has a full scholarship: no billing is created and nothing is charged. The family sees a scholarship card, never a $0 invoice.</p>
            ) : missing.length ? (
              <p className="text-body text-ink-body">Choose a course for {missing.map((r) => r.firstName).join(", ")} first; the price comes from the course and days.</p>
            ) : emails.size > 1 ? (
              <p className="text-body text-ink-body">Send students with different emails separately.</p>
            ) : (
              <div className="space-y-4">
                {/* One form: the first charge applies whichever way the family is told (two forms could create billing twice). */}
                <ActionForm
                  hidden={{ k: "billing.create", ref: regs.map((r) => r.reference) }}
                  submit="Create billing"
                  variant="primary"
                  done={`Billing created.${ctx.preview ? " Preview: no email was sent." : ""} The family page has the WhatsApp message to copy.`}
                >
                  <Field label="First charge" hint="Always the 1st of a month (billing day: 1st)." className="max-w-drawer">
                    <select name="firstCharge" defaultValue={first} className={inputClass}>
                      <option value={first}>Next billing day: {day(first)}</option>
                      <option value={second}>The one after: {day(second)}</option>
                    </select>
                  </Field>
                  <fieldset className="space-y-1">
                    <legend className="text-ui font-medium text-ink">Tell the family</legend>
                    <label className="flex min-h-11 items-center gap-2 text-ui text-ink">
                      <input type="radio" name="send" value="email" defaultChecked className="size-5 accent-(--primary)" />
                      Email the secure payment link
                    </label>
                    <label className="flex min-h-11 items-center gap-2 text-ui text-ink">
                      <input type="radio" name="send" value="copy" className="size-5 accent-(--primary)" />
                      I’ll send the WhatsApp message myself
                    </label>
                  </fieldset>
                </ActionForm>
              </div>
            )}
          </Panel>
        </div>
      )}
    </AdminShell>
  );
}

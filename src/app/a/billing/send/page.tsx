import Link from "next/link";
import { ActionForm, Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, type SearchParams } from "@/components/admin/AdminPage";
import { day, money } from "@/components/admin/format";
import { PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { courseById } from "@/content/pricing";
import { billingOf, fullFeeCents, nextMonth } from "@/lib/admin/ops";

/*
 * /a/billing/send?ref=…: send payment links in bulk (live plugin P5). The
 * ticked students grouped by billing email (one family, one subscription,
 * one link; no sibling discount), at most 25 families, each new or current,
 * with its monthly total. The first charge is always a coming 1st (K1).
 * Creating billing logs one entry per student; in the preview no email is
 * sent and nothing is charged.
 */

export const instant = false;
export const metadata = adminMeta("Send payment links", "/a/billing/send");

const MAX = 25;

export default async function SendPage({ searchParams }: SearchParams) {
  const raw = await searchParams;
  const refs = [...new Set((Array.isArray(raw.ref) ? raw.ref : raw.ref ? [raw.ref] : []).map(String))];
  const ctx = await adminContext("/a/billing/send");
  const s = ctx.snap;
  const regs = refs.map((ref) => s.registrations.find((r) => r.reference === ref)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  const groups = new Map<string, typeof regs>();
  for (const r of regs) groups.set(r.email.toLowerCase(), [...(groups.get(r.email.toLowerCase()) ?? []), r]);
  const first = `${nextMonth(s.now)}-01`;
  const second = `${nextMonth(`${nextMonth(s.now)}-01`)}-01`;
  const tooMany = groups.size > MAX;

  return (
    <AdminShell ctx={ctx} title="Send payment links" current="/a/billing">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Student billing
        </Link>{" "}
        / Send links
      </nav>
      <PageHeader title="Send payment links" lead="One link per family, grouped by billing email. Check the totals, choose the first charge, then create billing." />

      {regs.length === 0 ? (
        <Panel title="No students chosen">
          <p className="text-body text-ink-body">
            Tick students on <Link href="/a/billing?pill=not_set_up" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Student billing</Link> (Not set up or Link sent), then press Send links to selected.
          </p>
        </Panel>
      ) : (
        <div className="space-y-6">
          <Panel title={`${groups.size} ${groups.size === 1 ? "family" : "families"}, ${regs.length} ${regs.length === 1 ? "student" : "students"}`}>
            {tooMany ? <p className="mb-4 rounded-card bg-danger-tint px-4 py-3 text-ui text-danger">At most {MAX} families at a time. Untick some and try again.</p> : null}
            <ul className="divide-y divide-rule">
              {[...groups.entries()].map(([email, kids]) => {
                const b = billingOf(s, kids[0].familyId);
                const total = kids.reduce((sum, r) => sum + (r.agreedFeeCents ?? fullFeeCents(r) ?? 0), 0) + (b ? b.lines.filter((l) => !kids.some((k) => k.studentId === l.studentId)).reduce((x, l) => x + l.monthlyCents, 0) : 0);
                return (
                  <li key={email} className="flex flex-wrap items-start justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="text-body font-medium text-ink">
                        {kids[0].guardianName ?? `${kids[0].firstName} ${kids[0].lastName}`} <span className="text-ui font-normal text-ink-muted">· {email}</span>
                      </p>
                      <ul className="mt-1 text-ui text-ink-body">
                        {kids.map((r) => (
                          <li key={r.reference}>
                            {r.firstName} · {r.courseId ? courseById(r.courseId).label : "no course"} · {r.daysPerWeek} days · {r.agreedFeeCents === 0 ? "full scholarship" : money(r.agreedFeeCents ?? fullFeeCents(r))}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="text-right">
                      <StatusChip status={b ? "link_sent" : "new"} label={b ? "Current family" : "New family"} />
                      <p className="mt-1 text-ui text-ink">
                        <span className="tabular-nums">{money(total)}</span> a month
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="Create billing">
            <ActionForm hidden={{ k: "billing.create", ref: regs.map((r) => r.reference), send: "email" }} submit="Create billing and send emails" variant="primary" done={`Billing created for ${groups.size} ${groups.size === 1 ? "family" : "families"}. Preview: no email was sent.`} disabled={tooMany}>
              <Field label="First charge" hint="Always the 1st of a month (billing day: 1st)." className="max-w-drawer">
                <select name="firstCharge" defaultValue={first} className={inputClass}>
                  <option value={first}>Next billing day: {day(first)}</option>
                  <option value={second}>The one after: {day(second)}</option>
                </select>
              </Field>
            </ActionForm>
          </Panel>
        </div>
      )}
    </AdminShell>
  );
}

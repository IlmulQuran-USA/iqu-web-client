import Link from "next/link";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ReasonFields } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { day, money, fundName } from "@/components/admin/format";
import { Kpis, PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { ButtonLink } from "@/components/ui/Button";
import { courseById } from "@/content/pricing";
import { billingCards } from "@/lib/admin/kpis";
import { fullFeeCents, STOP_REASONS } from "@/lib/admin/ops";
import { BILLING_PILL, billingPill, billingTable } from "@/lib/admin/tables";

/*
 * /a/billing: Student billing (live plugin P4). Four cards, the seven pills
 * (All · Not set up · Needs course · Link sent · Active · Payment problem ·
 * Not billed), search, the live columns, and per row: open the family, check
 * and send the payment link, choose a course, or mark as left (with a
 * reason). Tick up to 25 rows to send links in one go ("Not set up"), or to
 * email families already on billing (live 3.7.22). Exports follow the
 * visible filters. One subscription per family, no sibling discount (D1).
 */

export const instant = false;
export const metadata = adminMeta("Student billing", "/a/billing");

const PILL_TONE: Record<string, "success" | "warning" | "danger" | "info" | "neutral"> = { not_set_up: "warning", needs_course: "warning", link_sent: "info", active: "success", problem: "danger", not_billed: "neutral" };

export default async function BillingPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/billing");
  const s = ctx.snap;
  const cards = billingCards(s);
  const missingCourse = s.registrations.filter((r) => r.program === "monthly" && !r.archived && !r.courseId).length;

  return (
    <AdminShell ctx={ctx} title="Student billing" current="/a/billing">
      <PageHeader
        title="Student billing"
        lead="Monthly students and their family billing: one subscription per family, charged on the 1st."
        actions={
          <>
            <ButtonLink href="/a/billing/add-student" variant="secondary">
              Add existing student
            </ButtonLink>
            <ButtonLink href="/a/billing/import" variant="ghost">
              Import
            </ButtonLink>
          </>
        }
      />
      <Kpis
        items={[
          { label: "Monthly students", value: cards.students, note: "in class (not left or archived)" },
          { label: "Billing active", value: cards.active, note: "families" },
          { label: "Not set up", value: money(cards.notSetUpCents), note: `a month, ${cards.notSetUp} families` },
          { label: "Payment problems", value: cards.problems, note: "families", tone: cards.problems ? "danger" : undefined },
        ]}
      />
      <div className="mt-4 space-y-2">
        {missingCourse ? (
          <p className="rounded-card bg-warning-tint px-4 py-3 text-ui text-ink">
            {missingCourse} {missingCourse === 1 ? "student has" : "students have"} no course (imported or older records). Choose a course before billing can start: see <Link href="/a/billing?pill=needs_course" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Needs course</Link>.
          </p>
        ) : null}
        {ctx.preview ? <p className="rounded-card bg-info-tint px-4 py-3 text-ui text-ink">Preview: Stripe is not connected. Links, emails and charges are shown, never sent or made.</p> : null}
      </div>

      <div className="mt-6">
        <DataTable
          def={billingTable}
          snap={s}
          params={params}
          basePath="/a/billing"
          show={["ref", "student", "guardian", "course", "regular", "discount", "monthly", "billing", "first"]}
          rowHref={(x) => `/a/registrations/${x.r.reference}`}
          selection={[
            { name: "ref", action: "/a/billing/send", label: "Send links to selected", eligible: (x) => Boolean(x.r.courseId) && billingPill(x) === "not_set_up" },
            // Live 3.7.22: a student already on billing ticks for "Send email to selected" (its own box: links and emails never mix).
            { name: "family", action: "/a/billing/email", label: "Send email to selected", eligible: (x) => Boolean(x.b) && !x.r.leftAt, value: (x) => x.b!.familyId },
          ]}
          empty="No monthly students yet."
          render={{
            guardian: (x) => x.r.guardianName ?? <span className="text-ink-muted">Adult learner</span>,
            course: (x) => (x.r.courseId ? `${courseById(x.r.courseId).navLabel ?? courseById(x.r.courseId).label} · ${x.r.daysPerWeek} days` : <StatusChip status="needs_course" label="Course missing" />),
            regular: (x) => money(fullFeeCents(x.r)),
            discount: (x) =>
              x.r.agreedFeeCents === 0 ? (
                <StatusChip status="scholarship" tone="info" label="Full scholarship" />
              ) : x.r.agreedFeeCents !== null ? (
                <span>
                  −{money(Math.max(0, (fullFeeCents(x.r) ?? 0) - x.r.agreedFeeCents))} <span className="text-ui-xs text-ink-muted">({fundName(x.r.agreedFeeFund)})</span>
                </span>
              ) : x.r.couponCode ? (
                "Coupon"
              ) : (
                "—"
              ),
            monthly: (x) => (x.r.agreedFeeCents === 0 ? "—" : money(x.r.agreedFeeCents ?? fullFeeCents(x.r))),
            billing: (x) => {
              const pill = billingPill(x);
              return <StatusChip status={pill} tone={PILL_TONE[pill]} label={x.r.leftAt ? "Left" : BILLING_PILL[pill]} />;
            },
            first: (x) => day(x.b?.nextChargeOn),
          }}
          actions={(x) => (
            <span className="flex flex-wrap items-center gap-1">
              {x.b ? (
                <Link href={`/a/billing/families/${x.b.familyId}`} className="inline-flex min-h-11 items-center rounded-button px-3 text-ui text-link underline-offset-2 hov:underline">
                  Family
                </Link>
              ) : null}
              {!x.r.courseId ? (
                <Link href={`/a/registrations/${x.r.reference}#tuition`} className="inline-flex min-h-11 items-center rounded-button px-3 text-ui text-link underline-offset-2 hov:underline">
                  Choose course
                </Link>
              ) : ["not_set_up", "link_sent"].includes(billingPill(x)) ? (
                <Link href={`/a/billing/check?ref=${x.r.reference}`} className="inline-flex min-h-11 items-center rounded-button px-3 text-ui text-link underline-offset-2 hov:underline">
                  {billingPill(x) === "link_sent" ? "Resend link" : "Send link"}
                </Link>
              ) : null}
              {!x.r.leftAt ? (
                <ActionDialog trigger="Left" triggerVariant="ghost" title={`Mark ${x.r.firstName} as left?`} description="Billing for this student stops from the next 1st. The record stays, with the reason." hidden={{ k: "fam.left", ref: x.r.reference, done: "Marked as left." }} submit="Mark as left">
                  <ReasonFields codes={STOP_REASONS} />
                </ActionDialog>
              ) : null}
            </span>
          )}
        />
      </div>
    </AdminShell>
  );
}

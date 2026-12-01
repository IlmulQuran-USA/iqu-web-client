import Link from "next/link";
import { ActionForm, Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { when } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { reviewTable, STATUS_LABEL } from "@/lib/admin/tables";

/*
 * /a/review: the review queue (architecture N7). Every open review reason,
 * oldest first; each one is resolved here or on its record with a short
 * note, which is kept with the reason and logged. An empty queue is a good
 * state, said plainly.
 */

export const instant = false;
export const metadata = adminMeta("Review queue", "/a/review");

const REASON_HELP: Record<string, string> = {
  location: "Location check: phone, IP country or residence outside the US and Canada",
  help: "Asked for help with fees",
  aid_request: "Asked for financial aid",
  existing_student: "Says they are an existing student",
  existing_unknown: "Existing student: not found in records",
  sibling: "May be a sibling of an enrolled student",
  payment_setup: "Payment setup did not finish",
  card_country: "Card issued outside the US and Canada",
  amount: "Amount does not match the published fee",
  coupon_used_up: "Coupon was used up at checkout",
};

export default async function ReviewPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/review");
  return (
    <AdminShell ctx={ctx} title="Review queue" current="/a/review">
      <PageHeader title="Review queue" lead="Enrollments that need a person to look at them, oldest first. Resolve each reason with a short note; it stays on the record and in the audit log." />
      <DataTable
        def={reviewTable}
        snap={ctx.snap}
        params={params}
        basePath="/a/review"
        rowHref={(x) => `/a/registrations/${x.r.reference}#review`}
        show={["opened", "ref", "student", "reason", "status"]}
        empty="Nothing waits for review. New enrollments that need a decision appear here."
        render={{
          opened: (x) => when(x.reason.openedAt),
          reason: (x) => (
            <span className="flex flex-col gap-1">
              <StatusChip status="review" label={x.reason.reason.replace(/_/g, " ")} />
              <span className="text-ui-xs text-ink-muted">
                {REASON_HELP[x.reason.reason] ?? ""}
                {x.reason.detail ? ` (${x.reason.detail})` : ""}
              </span>
            </span>
          ),
          status: (x) => <StatusChip status={x.r.status} label={STATUS_LABEL[x.r.status]} />,
          student: (x) => (
            <Link href={`/a/registrations/${x.r.reference}`} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
              {x.r.firstName} {x.r.lastName}
            </Link>
          ),
        }}
        actions={(x) => (
          <ActionForm hidden={{ k: "reg.resolve", ref: x.r.reference, reasonId: x.reason.id }} submit="Resolve" done="Resolved." inline className="min-w-80">
            <Field label="How it was resolved" className="min-w-52 flex-1">
              <input name="note" required minLength={3} className={inputClass} />
            </Field>
          </ActionForm>
        )}
      />
    </AdminShell>
  );
}

import Link from "next/link";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { AutoSubmitSelect } from "@/components/admin/AutoSubmitSelect";
import { DataTable } from "@/components/admin/DataTable";
import { money, fundName } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { fullFeeCents } from "@/lib/admin/ops";
import { registrationsTable, STATUS_LABEL } from "@/lib/admin/tables";

/*
 * /a/registrations (spec §7D.6 Registrations; live plugin screens P1–P2: the
 * Free, Summer L1, Summer L2 and Weekend lists in one, with program tabs).
 * Search (name, email, WhatsApp digits, IQU no), status (with Needs review),
 * course, fee and date filters, the Archived view, an inline status select,
 * and CSV/Excel exports that follow the filters.
 */

export const instant = false;
export const metadata = adminMeta("Enrollments", "/a/registrations");

const STATUS_OPTIONS = Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }));

export default async function RegistrationsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/registrations");
  const archived = params.archived === "1";
  const archivedCount = ctx.snap.registrations.filter((r) => r.archived).length;

  return (
    <AdminShell ctx={ctx} title="Enrollments" current="/a/registrations">
      <PageHeader
        title="Enrollments"
        lead="Every enrollment from the website, imports and the team. Open one for its full record and fee tools."
        actions={
          <>
            <Link href="/a/billing/add-student" className="inline-flex min-h-11 items-center rounded-button border border-ink-body px-4 text-ui font-medium text-ink hov:bg-ink/5">
              Add existing student
            </Link>
            <Link href="/a/billing/import" className="inline-flex min-h-11 items-center rounded-button border border-rule px-4 text-ui text-ink hov:bg-surface-2">
              Import
            </Link>
          </>
        }
      />
      <p className="mb-4">
        <Link
          href={archived ? "/a/registrations" : "/a/registrations?archived=1"}
          aria-current={archived ? "true" : undefined}
          className="inline-flex min-h-11 items-center gap-2 rounded-chip border border-rule px-3 text-ui text-ink-body hov:bg-surface-2 aria-[current=true]:border-accent-strong aria-[current=true]:bg-tint aria-[current=true]:text-ink"
        >
          {archived ? "Back to current enrollments" : `Archived (${archivedCount})`}
        </Link>
      </p>
      <DataTable
        def={registrationsTable}
        snap={ctx.snap}
        params={params}
        basePath="/a/registrations"
        keep={["archived"]}
        show={["ref", "student", "age", "program", "course", "fee", "help", "status", "created"]}
        rowHref={(r) => `/a/registrations/${r.reference}`}
        empty="No enrollments yet."
        render={{
          fee: (r) => money(r.agreedFeeCents ?? fullFeeCents(r)),
          status: (r) =>
            r.archived ? (
              <StatusChip status="archived" />
            ) : (
              <AutoSubmitSelect name="status" value={r.status} options={STATUS_OPTIONS} hidden={{ k: "reg.status", ref: r.reference }} label={`Status of ${r.reference}`} />
            ),
          help: (r) => (
            <span className="flex flex-wrap gap-1">
              {r.agreedFeeCents === 0 ? <StatusChip status="scholarship" tone="info" label="Full scholarship" /> : r.agreedFeeCents !== null ? <StatusChip status="agreed" tone="info" label={`Agreed fee · ${fundName(r.agreedFeeFund)}`} /> : null}
              {r.helpRequest && r.agreedFeeCents === null ? <StatusChip status="help" tone="warning" label={`Help asked · ${r.helpRequest.level === "full" ? "full" : `${r.helpRequest.level}%`}`} /> : null}
              {r.couponCode ? <StatusChip status="coupon" tone="neutral" label="Coupon" /> : null}
              {r.reviewReasons.some((x) => !x.resolvedAt) ? <StatusChip status="review" label={`Review: ${r.reviewReasons.filter((x) => !x.resolvedAt).map((x) => x.reason.replace(/_/g, " ")).join(", ")}`} /> : null}
            </span>
          ),
        }}
      />
    </AdminShell>
  );
}

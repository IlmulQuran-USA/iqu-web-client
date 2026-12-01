import Link from "next/link";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { money, when } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { auditTable } from "@/lib/admin/tables";

/*
 * /a/audit (architecture audit_log): every admin change: who, when (CT),
 * what, the amount for money actions, the reason, and before → after.
 * Filter by kind or money actions only; the export follows the filters.
 */

export const instant = false;
export const metadata = adminMeta("Audit log", "/a/audit");

const ENTITY_HREF: Record<string, (id: string) => string | null> = {
  registration: (id) => `/a/registrations/${id}`,
  family: (id) => `/a/billing/families/${id}`,
  coupon: () => "/a/coupons",
};

export default async function AuditPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/audit");
  return (
    <AdminShell ctx={ctx} title="Audit log" current="/a/audit">
      <PageHeader title="Audit log" lead="Every change made in the admin, with its reason. Nothing here can be edited." />
      <DataTable
        def={auditTable}
        snap={ctx.snap}
        params={params}
        basePath="/a/audit"
        empty="No changes yet."
        render={{
          at: (a) => when(a.at),
          actor: (a) => (
            <span>
              {a.actor}
              {a.actorRoles.includes("billing_admin") ? <span className="block text-ui-xs text-ink-muted">billing admin</span> : null}
            </span>
          ),
          entity: (a) => {
            const href = ENTITY_HREF[a.entity]?.(a.entityId);
            return href ? (
              <Link href={href} className="inline-flex min-h-11 items-center text-link underline-offset-2 hov:underline">
                {a.entity} {a.entityId}
              </Link>
            ) : (
              `${a.entity} ${a.entityId}`
            );
          },
          amount: (a) => (a.amountCents === null ? "—" : money(a.amountCents)),
          reason: (a) => <span className="block max-w-64 whitespace-normal">{a.reason ?? "—"}</span>,
          change: (a) => <span className="block max-w-80 whitespace-normal">{[a.before, a.after].filter(Boolean).join(" → ") || "—"}</span>,
        }}
      />
    </AdminShell>
  );
}

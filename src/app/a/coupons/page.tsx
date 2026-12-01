import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionForm } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { day, money } from "@/components/admin/format";
import { Kpis, PageHeader } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { ButtonLink } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { COUPON_COURSES } from "@/lib/admin/coupons";
import { couponState, couponsTable, couponTotalCents } from "@/lib/admin/tables";

/*
 * /a/coupons (live plugin P15): cards, total discount given split by
 * course, tabs All · Active · Used up · Expired · Disabled, search and
 * course filter, and per coupon: copy the code, enable or disable, delete.
 * Codes keep the live format (six random characters). The export follows
 * the visible filters (owner answer 11). No edit screen (live parity).
 */

export const instant = false;
export const metadata = adminMeta("Coupons", "/a/coupons");

const STATE_LABEL = { active: "Active", used_up: "Used up", expired: "Expired", disabled: "Disabled" } as const;

export default async function CouponsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/coupons");
  const s = ctx.snap;
  const totals = COUPON_COURSES.map((c) => ({ ...c, cents: s.coupons.filter((x) => x.courseKey === c.key).reduce((n, x) => n + couponTotalCents(x, s), 0) }));
  const all = totals.reduce((n, t) => n + t.cents, 0);
  const courseLabel = (key: string) => COUPON_COURSES.find((c) => c.key === key)?.label ?? key;

  return (
    <AdminShell ctx={ctx} title="Coupons" current="/a/coupons">
      <PageHeader
        title="Coupons"
        lead="Scholarship and occasion codes families type at enrollment. Each use is counted against its fund in the Zakat ledger."
        actions={
          <ButtonLink href="/a/coupons/new" variant="primary">
            New coupon
          </ButtonLink>
        }
      />
      <Kpis
        items={[
          { label: "Coupons", value: s.coupons.length },
          { label: "Active", value: s.coupons.filter((c) => couponState(c, s.anchor) === "active").length },
          { label: "Times used", value: s.coupons.reduce((n, c) => n + c.used, 0) },
          { label: "Total discount given", value: money(all), note: totals.filter((t) => t.cents).map((t) => `${t.label} ${money(t.cents)}`).join(" · ") || "None yet" },
        ]}
      />
      <div className="mt-6">
        <DataTable
          def={couponsTable}
          snap={s}
          params={params}
          basePath="/a/coupons"
          empty="No coupons yet. Create one for an occasion or a scholarship."
          render={{
            code: (c) => (
              <span className="flex items-center gap-2">
                <code className="font-mono text-ui text-ink">{c.code}</code>
                <CopyButton value={c.code} label={`code ${c.code}`} />
              </span>
            ),
            course: (c) => courseLabel(c.courseKey),
            expires: (c) => day(c.expiresOn),
            uses: (c) => (
              <span className="flex min-w-32 items-center gap-2">
                <span aria-hidden="true" className="h-2 w-20 rounded-chip bg-surface">
                  <span className="block h-2 rounded-chip bg-ink-body" style={{ width: `${c.maxUses ? Math.min(100, (c.used / c.maxUses) * 100) : 0}%` }} />
                </span>
                <span className="tabular-nums">
                  {c.used} of {c.maxUses || "unlimited"}
                </span>
              </span>
            ),
            state: (c) => {
              const st = couponState(c, s.anchor);
              return <StatusChip status={st} label={STATE_LABEL[st]} />;
            },
            total: (c) => money(couponTotalCents(c, s)),
          }}
          actions={(c) => (
            <span className="flex flex-wrap items-center gap-1">
              <ActionForm hidden={{ k: "coupon.toggle", code: c.code }} submit={c.status === "active" ? "Disable" : "Enable"} done={c.status === "active" ? "Disabled." : "Enabled."} variant="ghost" inline />
              <ActionDialog trigger="Delete" triggerVariant="ghost" title={`Delete ${c.code}?`} description={c.used ? `It was used ${c.used} times. The ledger keeps those rows; the code stops working.` : "The code stops working. This cannot be undone."} hidden={{ k: "coupon.delete", code: c.code, done: "Coupon deleted." }} submit="Delete coupon" danger />
            </span>
          )}
        />
      </div>
    </AdminShell>
  );
}

import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionForm } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { DataTable } from "@/components/admin/DataTable";
import { day, money } from "@/components/admin/format";
import { Kpis, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { ButtonLink } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { couponCourseLabel as courseLabel } from "@/lib/admin/coupons";
import { couponState, couponsTable, couponTotalCents, discountBreakdown } from "@/lib/admin/tables";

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
  // The live Coupon List cards (P15a) and its five-way Total Discount Given.
  const discounts = discountBreakdown(s);
  const special = discounts.rows.find((d) => d.key === "special")!;
  const active = s.coupons.filter((c) => couponState(c, s.anchor) === "active").length;
  const redeemed = s.coupons.reduce((n, c) => n + c.used, 0);
  const capacity = s.coupons.length && s.coupons.every((c) => c.maxUses > 0) ? s.coupons.reduce((n, c) => n + c.maxUses, 0) : null;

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
          { label: "Total coupons", value: s.coupons.length, note: `${s.coupons.length} created` },
          { label: "Active", value: active, note: active ? "can be used now" : "None available: create a coupon" },
          { label: "Special discount", value: special.students, note: "students on a special discount" },
          { label: "Expired", value: s.coupons.filter((c) => couponState(c, s.anchor) === "expired").length, note: "end date has passed" },
          { label: "Times redeemed", value: redeemed, note: capacity === null ? "across all coupons" : `${redeemed} of ${capacity} uses` },
        ]}
      />
      <Panel title="Total discount given" className="mt-6" actions={<span className="font-display text-heading-md tabular-nums text-ink">{money(discounts.total)}</span>}>
        <p className="mb-3 text-ui text-ink-muted">All time, from the Zakat and Special ledger.</p>
        <ul className="space-y-3">
          {discounts.rows.map((d) => {
            const share = discounts.total ? Math.round((d.cents / discounts.total) * 100) : 0;
            return (
              <li key={d.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-ui sm:grid-cols-[12rem_minmax(0,1fr)_7rem_9rem]">
                <span className="text-ink-body">{d.label}</span>
                <span className="text-right tabular-nums text-ink sm:order-3">{money(d.cents)}</span>
                <span role="img" aria-label={`${share}% of the total`} className="col-span-2 h-2 rounded-chip bg-surface sm:order-2 sm:col-span-1">
                  <span className="block h-2 rounded-chip bg-ink-body" style={{ width: `${share}%` }} />
                </span>
                <span className="col-span-2 text-ui-xs text-ink-muted sm:order-4 sm:col-span-1">
                  {share}% · {d.students} {d.students === 1 ? "student" : "students"}
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>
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

import Link from "next/link";
import { ActionForm, Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { day } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { COUPON_COURSES } from "@/lib/admin/coupons";

/*
 * /a/coupons/new (live plugin P14): occasion, description, course (or all),
 * percent or fixed amount, maximum uses (0 = unlimited) and expiry. The code
 * is made when it is saved, in the live format {SHORT}-{YYMMDD}-{RAND6}-
 * {VALUE} (six random characters), and shown with the success message.
 * The same limits as live are checked again on the server.
 */

export const instant = false;
export const metadata = adminMeta("New coupon", "/a/coupons/new");

export default async function NewCouponPage() {
  const ctx = await adminContext("/a/coupons/new");
  const s = ctx.snap;
  const inThirty = new Date(new Date(`${s.anchor}T12:00:00Z`).getTime() + 30 * 86_400_000).toISOString().slice(0, 10);
  return (
    <AdminShell ctx={ctx} title="New coupon" current="/a/coupons">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/coupons" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Coupons
        </Link>{" "}
        / New coupon
      </nav>
      <PageHeader title="New coupon" lead="The code is made when you save, in the same format as today: course, date, six random characters, value." />
      <div className="max-w-form">
        <ActionForm hidden={{ k: "coupon.create", code: "", done: "Coupon created." }} submit="Create coupon" variant="primary">
          <Field label="Occasion" hint="Up to 150 characters, e.g. Ramadan 2027.">
            <input name="occasion" required maxLength={150} className={inputClass} />
          </Field>
          <Field label="Description" hint="Optional; for the team only. Up to 500 characters.">
            <textarea name="description" maxLength={500} rows={3} className={inputClass} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Course">
              <select name="courseKey" defaultValue="ALL" className={inputClass}>
                {COUPON_COURSES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Discount type">
              <select name="type" defaultValue="percent" className={inputClass}>
                <option value="percent">Percent off</option>
                <option value="fixed">Fixed amount off (USD a month)</option>
              </select>
            </Field>
            <Field label="Value" hint="Percent: 1 to 100. Fixed: dollars, at most $10,000.">
              <input name="value" inputMode="decimal" required className={inputClass} />
            </Field>
            <Field label="Maximum uses" hint="0 means unlimited.">
              <input name="maxUses" type="number" min={0} max={9999} defaultValue={1} className={inputClass} />
            </Field>
            <Field label="Expires on" hint={`Today is ${day(s.anchor)}.`}>
              <input name="expiresOn" type="date" min={s.anchor} defaultValue={inThirty} required className={inputClass} />
            </Field>
          </div>
        </ActionForm>
        <p className="mt-4 text-ui text-ink-muted">
          After saving, find the code with a Copy button in <Link href="/a/coupons" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Coupons</Link>.
        </p>
      </div>
    </AdminShell>
  );
}

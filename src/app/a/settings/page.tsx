import Link from "next/link";
import { ActionForm, Field, inputClass, ReasonFields } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { day, when } from "@/components/admin/format";
import { Facts, PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { site } from "@/content/site";

/*
 * /a/settings (spec §7D.6; live plugin P13). One card per area, each saved
 * on its own and logged: organisation (read from the site), fee schedule
 * (read-only; Courses), term dates, attendance thresholds (editable,
 * validated, logged; spec §7C reads them from here, never hard-coded),
 * notification templates, Zoom and the integrations' status, enrollment
 * switches (the billing day is shown read-only as "1st": owner answer 12,
 * K1), receipts, Zelle, and the Stripe maintenance jobs. Not ported on
 * purpose: the test/live site-mode switch and the GeoLite2 card (D7).
 */

export const instant = false;
export const metadata = adminMeta("Settings", "/a/settings");

const TEMPLATES = [
  "Enrollment received (family)",
  "Payment link (family)",
  "Payment link reminder, 3 and 7 days (family)",
  "Card setup reminder, 24 and 72 hours (family)",
  "Payment failed (family)",
  "Receipt (family)",
  "Summer reminder, 24 hours (family)",
  "Daily summary at 9 PM (team)",
];

export default async function SettingsPage() {
  const ctx = await adminContext("/a/settings");
  const s = ctx.snap;
  const st = s.settings;
  const receiptLog = s.audit.filter((a) => a.action === "settings" && a.entityId.includes("receiptsBy"));

  return (
    <AdminShell ctx={ctx} title="Settings" current="/a/settings">
      <PageHeader title="Settings" lead="Each card saves on its own, and every change is logged with its reason." actions={<Link href="/a/settings/home" className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2">Home page hero</Link>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Organisation">
          <Facts
            items={[
              ["Name", site.name],
              ["Legal name", site.legalName],
              ["Tax status", `${site.taxStatus} · EIN ${site.ein}`],
              ["Address", `${site.address.line1}, ${site.address.line2}`],
              ["Phone", site.phone?.display ?? "—"],
              ["Email", site.email ?? "—"],
            ]}
          />
          <p className="mt-3 text-ui text-ink-muted">From the site&rsquo;s own details; changed in the site content.</p>
        </Panel>

        <Panel title="Fees and terms">
          <Facts
            items={[
              ["Monthly fee schedule", <Link key="c" href="/a/courses" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Courses (read-only)</Link>],
              ["Billing day", "1st of each month"],
              ["Summer Ilm Camp 2026", `${day("2026-06-01")} to ${day("2026-07-31")} (finished)`],
              ["Summer Ilm Camp 2027", "Dates coming soon"],
              ["Weekend Ilm Program", "Saturday and Sunday, 10–11 AM CT"],
            ]}
          />
          <p className="mt-3 text-ui text-ink-muted">The billing day is the 1st for every family and cannot be changed here.</p>
          {/* Live "Zelle end date" (Messages to families card), editable as live: owner, 3 Dec 2026. */}
          <ActionForm hidden={{ k: "settings" }} submit="Save Zelle end date" done="Zelle end date saved. Payment messages follow it.">
            <Field label="Zelle end date" hint="When set, every payment link message adds: “From [this date], tuition can no longer be sent by Zelle.” Leave it empty to leave the line out.">
              <input name="zelleEnd" type="date" defaultValue={st.zelleEndDate ?? ""} className={inputClass} />
            </Field>
            <ReasonFields />
          </ActionForm>
        </Panel>

        <Panel title="Attendance thresholds">
          <p className="mb-3 text-ui text-ink-body">How Zoom minutes become a status. Present and Partial are shares of the scheduled class; the no-show alert goes out this many minutes after the start.</p>
          <ActionForm hidden={{ k: "settings" }} submit="Save thresholds" done="Thresholds saved. New classes use them.">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Present at (%)">
                <input name="present" type="number" min={1} max={100} defaultValue={st.thresholds.presentPercent} className={inputClass} />
              </Field>
              <Field label="Partial at (%)">
                <input name="partial" type="number" min={1} max={99} defaultValue={st.thresholds.partialPercent} className={inputClass} />
              </Field>
              <Field label="No-show alert (min)">
                <input name="noShow" type="number" min={1} max={60} defaultValue={st.thresholds.noShowAlertMinutes} className={inputClass} />
              </Field>
            </div>
            <ReasonFields />
          </ActionForm>
        </Panel>

        <Panel title="Enrollment">
          <ActionForm hidden={{ k: "settings" }} submit="Save enrollment settings" done="Enrollment settings saved.">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Country check" hint="Monitor flags families outside the US and Canada for review; Enforce also blocks the card step.">
                <select name="countryCheck" defaultValue={st.countryCheck} className={inputClass}>
                  <option value="off">Off</option>
                  <option value="monitor">Monitor</option>
                  <option value="enforce">Enforce</option>
                </select>
              </Field>
              <Field label="Card step for the free month">
                <select name="freePaymentStep" defaultValue={st.freePaymentStep ? "on" : "off"} className={inputClass}>
                  <option value="on">On: card set up at enrollment</option>
                  <option value="off">Off: link sent later</option>
                </select>
              </Field>
              <Field label="Summer fee (USD)">
                <input name="summerFee" inputMode="decimal" defaultValue={(st.summerFeeCents / 100).toFixed(2)} className={inputClass} />
              </Field>
              <Field label="Summer supported fee (USD)" hint="Never shown publicly.">
                <input name="summerSupported" inputMode="decimal" defaultValue={(st.summerSupportedCents / 100).toFixed(2)} className={inputClass} />
              </Field>
            </div>
            <p className="text-ui text-ink-body">
              Billing day: <strong>1st</strong> (read-only)
            </p>
            <ReasonFields />
          </ActionForm>
        </Panel>

        <Panel title="Receipts">
          <ActionForm hidden={{ k: "settings" }} submit="Save receipts setting" done="Receipts setting saved.">
            <Field label="Who sends tuition receipts">
              <select name="receiptsBy" defaultValue={st.receiptsBy} className={inputClass}>
                <option value="iqu">Ilm-Ul-Quran USA (our receipt email)</option>
                <option value="stripe">Stripe</option>
              </select>
            </Field>
            <label className="flex min-h-11 items-center gap-2 text-ui text-ink">
              <input type="checkbox" name="confirm" required className="size-4 accent-(--primary)" />
              I understand families get one receipt, from the sender chosen here.
            </label>
            <ReasonFields />
          </ActionForm>
          <div className="mt-4">
            <h3 className="text-ui font-medium text-ink">Changes</h3>
            {receiptLog.length ? (
              <ul className="mt-1 space-y-1 text-ui text-ink-body">
                {receiptLog.map((a) => (
                  <li key={a.id}>
                    {when(a.at)} · {a.actor}: {a.after} ({a.reason})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-ui text-ink-muted">No changes yet.</p>
            )}
          </div>
        </Panel>

        <Panel title="Zoom and integrations">
          <ul className="space-y-2 text-ui">
            {/* W-ADM-12.3 (parity audit, 3 Dec 2026): the Zoom account and licence pool (spec §7D.6 Settings). Sample until the Zoom restructure (spec §8 item 18). */}
            <li>
              <span>Zoom account and licence pool</span>
              <ul className="mt-1 divide-y divide-rule border-y border-rule">
                {s.zoomAccounts.map((a) => {
                  const teachers = s.teachers.filter((t) => t.zoomAccount === a.id).length;
                  const classes = s.registrations.filter((r) => r.classSetup?.host === a.id).length;
                  return (
                    <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2">
                      <span>
                        <span className="block font-medium text-ink">{a.id}</span>
                        <span className="block text-ink-muted">
                          {a.licensed ? "Licensed" : "Basic, 40 min limit"} · {teachers} {teachers === 1 ? "teacher" : "teachers"} · {classes} {classes === 1 ? "class" : "classes"}
                        </span>
                      </span>
                      {a.connected ? <StatusChip status="success" tone="success" label="Connected" /> : <StatusChip status="warning" tone="warning" label="Not connected yet" />}
                    </li>
                  );
                })}
              </ul>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span>Zoom webhooks (attendance)</span>
              <StatusChip status="warning" tone="warning" label="Not connected yet" />
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span>Stripe (tuition)</span>
              <StatusChip status="warning" tone="warning" label={ctx.preview ? "Preview: not connected" : "Not connected yet"} />
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span>Zeffy (donations)</span>
              <span className="flex items-center gap-2">
                <StatusChip status="readonly" tone="neutral" label="Read only" />
                <span className="text-ink-muted">settings stay in WordPress</span>
              </span>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span>Email (Gmail)</span>
              <StatusChip status="success" tone="success" label="Connected" />
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2">
              <span>Telegram bots (teachers and team)</span>
              <span className="text-ink-muted">run by the team&rsquo;s own scripts</span>
            </li>
          </ul>
        </Panel>

        <Panel title="Notification templates">
          <ul className="space-y-1 text-ui text-ink-body">
            {TEMPLATES.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-3 text-ui text-ink-muted">Editing the wording arrives with the live email sender. WhatsApp messages are always sent by a person.</p>
          <Link href="/a/settings/emails" className="mt-2 inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2">
            Preview the family emails
          </Link>
        </Panel>

        <Panel title="Stripe maintenance">
          <p className="mb-3 text-ui text-ink-body">Read Stripe again for every family, or fill in payment history from Stripe. Both only read from Stripe.</p>
          <div className="flex flex-wrap gap-3">
            <span aria-disabled="true" className="inline-flex min-h-11 cursor-not-allowed items-center rounded-button border border-rule px-4 text-ui text-ink-muted">
              Sync all families
            </span>
            <span aria-disabled="true" className="inline-flex min-h-11 cursor-not-allowed items-center rounded-button border border-rule px-4 text-ui text-ink-muted">
              Backfill payment history
            </span>
          </div>
          <p className="mt-2 text-ui text-ink-muted">Available once Stripe is connected.</p>
        </Panel>
      </div>
    </AdminShell>
  );
}

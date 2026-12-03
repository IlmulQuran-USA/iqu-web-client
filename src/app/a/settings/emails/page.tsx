import Link from "next/link";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { PageHeader, Panel } from "@/components/admin/Panel";
import type { AdminSnapshot } from "@/data";
import type { BillingStatus } from "@/data/contracts/billing";
import { billingEmail, emailFactsFor, linkReminderEmail, receiptEmail, type BillingEmailFacts } from "@/lib/admin/billing-emails";
import { cardReminderEmail, type Email } from "@/lib/server/enroll/messages";
import { cn } from "@/lib/cn";

/*
 * /a/settings/emails: every family email, shown with a sample family from the data (parity audit gaps 7–9: the live
 * texts of iqu-registration 3.7.22). The email as the family sees it, its subject and its plain-text twin. Nothing is
 * sent from here. Links are samples.
 */

export const instant = false;
export const metadata = adminMeta("Family emails", "/a/settings/emails");

type Template = { key: string; label: string; when: string; states: BillingStatus[]; make: (f: BillingEmailFacts, s: AdminSnapshot) => Email | null };

const TEMPLATES: Template[] = [
  { key: "setup", label: "Set up monthly tuition", when: "Sent by the team (Send email), or with Send email to selected, before the card is added.", states: ["not_sent", "link_sent"], make: (f) => billingEmail("setup", f) },
  { key: "reminder-3", label: "Link reminder, 3 days", when: "Automatic, 3 days after the link was sent, while no card is added.", states: ["link_sent"], make: (f) => linkReminderEmail(f, false) },
  { key: "reminder-7", label: "Link reminder, 7 days", when: "Automatic, 7 days after the link was sent, while no card is added.", states: ["link_sent"], make: (f) => linkReminderEmail(f, true) },
  { key: "account", label: "Your billing page", when: "Sent by the team when billing is running.", states: ["active", "free_month", "waiting_first_charge"], make: (f) => billingEmail("account", f) },
  { key: "problem", label: "Payment did not go through", when: "Sent by the team after a failed payment.", states: ["past_due", "unpaid"], make: (f) => billingEmail("problem", f) },
  { key: "stopped", label: "Monthly tuition stopped", when: "Sent by the team after billing stops.", states: ["canceled", "ending"], make: (f) => billingEmail("stopped", f) },
  {
    key: "receipt",
    label: "Receipt",
    when: "Automatic after each paid month, when Ilm-Ul-Quran USA sends the receipts (Settings → Receipts).",
    states: ["active"],
    make: (f, s) => {
      const p = f.billing.payments.filter((x) => x.status === "paid").sort((a, b) => b.on.localeCompare(a.on))[0];
      return p ? receiptEmail(f, { payment: p, receiptNo: p.id.toUpperCase(), invoiceUrl: "https://invoice.stripe.com/sample", today: s.anchor }) : null;
    },
  },
  { key: "card-24", label: "Card reminder, 24 hours", when: "Automatic, 24 hours after a website enrollment that did not add a card.", states: [], make: (f) => cardReminderEmail(f.to ?? "", f.students[0]?.firstName ?? "", f.link, false) },
  { key: "card-72", label: "Card reminder, 72 hours", when: "Automatic, 72 hours after, the last reminder.", states: [], make: (f) => cardReminderEmail(f.to ?? "", f.students[0]?.firstName ?? "", f.link, true) },
];

/** A family in one of the template's states (one with a paid month for the receipt), else the first family. */
function sampleFor(s: AdminSnapshot, t: Template): string | null {
  const fits = s.billing.filter((b) => (!t.states.length || t.states.includes(b.status)) && (t.key !== "receipt" || b.payments.some((p) => p.status === "paid")));
  // A family with students on the billing reads best (a cancelled one may have none left).
  const fit = fits.find((b) => b.lines.length > 0) ?? fits[0];
  return (fit ?? s.billing[0])?.familyId ?? null;
}

export default async function EmailsPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/settings/emails");
  const s = ctx.snap;
  const t = TEMPLATES.find((x) => x.key === params.t) ?? TEMPLATES[0];
  const familyId = sampleFor(s, t);
  const facts = familyId ? emailFactsFor(s, familyId) : null;
  const mail = facts ? t.make(facts, s) : null;

  return (
    <AdminShell ctx={ctx} title="Family emails" current="/a/settings">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/settings" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Settings
        </Link>{" "}
        / Family emails
      </nav>
      <PageHeader title="Family emails" lead="Each email as a family receives it, shown with a sample family. Nothing is sent from this page." />
      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label="Emails">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-0">
            {TEMPLATES.map((x) => (
              <li key={x.key}>
                {/* No prefetch: each item renders a whole email on the server. */}
                <Link
                  href={`/a/settings/emails?t=${x.key}`}
                  prefetch={false}
                  aria-current={x.key === t.key ? "page" : undefined}
                  className={cn("inline-flex min-h-11 items-center rounded-button px-3 text-ui lg:flex lg:w-full", x.key === t.key ? "bg-surface-2 font-medium text-ink" : "text-link underline-offset-2 hov:underline")}
                >
                  {x.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Panel title={t.label}>
          <p className="text-ui text-ink-body">{t.when}</p>
          {mail && facts ? (
            <>
              <dl className="mt-4 grid gap-x-4 gap-y-1 text-ui sm:grid-cols-[6rem_minmax(0,1fr)]">
                <dt className="text-ink-muted">Subject</dt>
                <dd className="min-w-0 font-medium text-ink">{mail.subject}</dd>
                <dt className="text-ink-muted">Sample</dt>
                <dd className="min-w-0 text-ink-body">
                  <Link href={`/a/billing/families/${familyId}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
                    {facts.guardianName || "Family"}
                  </Link>{" "}
                  · links are samples
                </dd>
              </dl>
              <iframe title={`${t.label}: the email as the family sees it`} srcDoc={mail.html} sandbox="" width={640} height={900} className="mt-4 h-[56rem] w-full rounded-card border border-rule bg-paper" />
              <details className="mt-4">
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-ui text-link underline underline-offset-2">Plain-text version</summary>
                <pre className="mt-2 max-h-96 overflow-y-auto rounded-input bg-surface-2 p-3 font-sans text-ui whitespace-pre-wrap text-ink">{mail.text}</pre>
              </details>
            </>
          ) : (
            <p className="mt-4 text-ui text-ink-muted">No family in the data fits this email yet.</p>
          )}
        </Panel>
      </div>
    </AdminShell>
  );
}

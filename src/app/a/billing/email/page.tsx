import Link from "next/link";
import { ActionForm } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, type SearchParams } from "@/components/admin/AdminPage";
import { PageHeader, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { BULK_MAX, bulkOutcome } from "@/lib/admin/billing-emails";

/*
 * /a/billing/email?family=…: "Send email to selected" (live iqu-registration 3.7.22; parity audit gap 8b). The
 * families ticked on Student billing, each once, at most 25. Before anything is sent the page lists, per family,
 * the email it will get (the kind that fits its status: setup, payment problem, stopped or billing page) or why it
 * will not get one, with the live reasons (no valid email address; every student Left or Archived; record not
 * found). This page is the confirmation (live: a "Send the email to N families?" prompt). Each family is logged.
 * In the preview nothing is sent.
 */

export const instant = false;
export const metadata = adminMeta("Send email to selected", "/a/billing/email");

export default async function BulkEmailPage({ searchParams }: SearchParams) {
  const raw = await searchParams;
  const ids = [...new Set((Array.isArray(raw.family) ? raw.family : raw.family ? [raw.family] : []).map(String).filter(Boolean))];
  const ctx = await adminContext("/a/billing/email");
  const s = ctx.snap;
  const tooMany = ids.length > BULK_MAX;
  const outcomes = tooMany ? [] : ids.map((id) => bulkOutcome(s, id));
  const sent = outcomes.filter((o) => o.sent).length;
  const notSent = outcomes.length - sent;

  return (
    <AdminShell ctx={ctx} title="Send email to selected" current="/a/billing">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Student billing
        </Link>{" "}
        / Send email
      </nav>
      <PageHeader title="Send email to selected" lead="Each family gets the email that fits its billing status. Check the list, then send." />

      {ids.length === 0 ? (
        <Panel title="No families chosen">
          <p className="text-body text-ink-body">
            Tick students already on billing on{" "}
            <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
              Student billing
            </Link>
            , then press Send email to selected.
          </p>
        </Panel>
      ) : tooMany ? (
        <Panel title={`${ids.length} families chosen`}>
          <p role="alert" className="rounded-card bg-danger-tint px-4 py-3 text-ui text-danger">
            Please choose at most {BULK_MAX} families at a time. Nothing was sent.
          </p>
          <p className="mt-3 text-ui text-ink-body">
            <Link href="/a/billing" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
              Back to Student billing
            </Link>
          </p>
        </Panel>
      ) : (
        <div className="space-y-6">
          <Panel title={`${ids.length} ${ids.length === 1 ? "family" : "families"}: ${sent} will get an email, ${notSent} will not`}>
            <ul className="divide-y divide-rule">
              {outcomes.map((o) => (
                <li key={o.familyId} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-start">
                  <span className="min-w-0 text-body font-medium text-ink">{o.who}</span>
                  <span className="min-w-0 text-ui text-ink-body">
                    {o.sent ? (
                      <>
                        <span className="block text-ink">{o.subject}</span>
                        <span className="block text-ink-muted">{o.text.replace(/^Sent to (.*)\.$/, "To $1")}</span>
                      </>
                    ) : (
                      o.text
                    )}
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    {o.sent ? <StatusChip status="ready" tone="success" label="Will be sent" /> : <StatusChip status="blocked" tone="warning" label="Not sent" />}
                    {!o.text.includes("not found") ? (
                      <Link href={`/a/billing/families/${o.familyId}#message`} className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2">
                        Message
                      </Link>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Send">
            <ActionForm
              hidden={{ k: "fam.bulkEmail", family: ids }}
              submit={sent === 1 ? "Send 1 email" : `Send ${sent} emails`}
              variant="primary"
              done={`${sent} sent, ${notSent} not sent. Preview: nothing was sent.`}
              disabled={sent === 0}
            />
            {sent === 0 ? <p className="mt-2 text-ui text-ink-muted">None of these families can get an email. Use the message card on each family page instead.</p> : null}
          </Panel>
        </div>
      )}
    </AdminShell>
  );
}

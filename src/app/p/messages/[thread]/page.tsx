import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { ReplyForm } from "@/components/family/MessageForms";
import { Saved } from "@/components/family/fields";
import { MarkSeen } from "@/components/family/small-forms";
import { MoreLink, PreviewNote } from "@/components/family/ui";
import { dateIn, timeWithZone } from "@/components/portal/format";
import { cn } from "@/lib/cn";

/*
 * /p/messages/[thread]: one conversation with our team. Looked up only among
 * the family's own threads (anything else is a 404). Opening it marks the
 * team's replies as read. Times in the family's zone.
 */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/p/messages/[thread]">): Promise<Metadata> {
  const { thread } = await params;
  return familyMeta("Message", `/p/messages/${thread}`);
}

export default async function ThreadPage({ params, searchParams }: PageProps<"/p/messages/[thread]">) {
  const { thread } = await params;
  const sent = (await searchParams).sent === "1";
  const ctx = await familyContext(`/p/messages/${thread}`);
  const { view, zone } = ctx;
  const t = view.threads.find((x) => x.id === thread);
  if (!t) notFound();
  const seen = view.notices.filter((n) => n.kind === "message" && !n.read && n.href === `/p/messages/${t.id}`).map((n) => n.id);

  return (
    <FamilyShell ctx={ctx} title="Messages" current="/p/messages">
      <div className="max-w-form space-y-6">
        <MoreLink href="/p/messages">All messages</MoreLink>
        <h1 className="font-display text-heading-xl font-medium text-balance break-words text-ink">{t.subject}</h1>
        {sent ? (
          <div role="status" className="space-y-2">
            <Saved>Sent to our team. We reply within 2 working days.</Saved>
            {ctx.preview ? <PreviewNote>Preview: nothing was emailed. Our team sees your message in their inbox and on your family’s page while you stay in this browser session.</PreviewNote> : null}
          </div>
        ) : null}
        <ol className="space-y-3">
          {t.messages.map((m) => (
            <li key={m.id} className={cn("rounded-card px-4 py-3", m.from === "admin" ? "mr-6 bg-surface-2 sm:mr-16" : "ml-6 border border-rule sm:ml-16")}>
              <p className="text-ui-sm text-ink-muted">
                {m.from === "admin" ? "Ilm-Ul-Quran USA team" : "You"} · {dateIn(new Date(m.at), zone)}, {timeWithZone(new Date(m.at), zone)}
              </p>
              <p className="mt-1 text-body whitespace-pre-wrap text-ink">{m.text}</p>
            </li>
          ))}
        </ol>
        <ReplyForm threadId={t.id} />
        <MarkSeen ids={seen} />
      </div>
    </FamilyShell>
  );
}

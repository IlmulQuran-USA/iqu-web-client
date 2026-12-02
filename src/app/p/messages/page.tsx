import Link from "next/link";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { Empty, PageHead } from "@/components/family/ui";
import { dateIn } from "@/components/portal/format";
import { ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/*
 * /p/messages (plan §4.3; owner answer 7): the family's conversations with
 * our team. There is no teacher inbox: our team answers and passes on what a
 * teacher needs. The stated reply time; newest conversation first; a reply
 * from the team not yet read is marked New.
 */

export const instant = false;
export const metadata = familyMeta("Messages", "/p/messages", "Your messages with the Ilm-Ul-Quran USA team.");

export default async function MessagesPage() {
  const ctx = await familyContext("/p/messages");
  const { view, zone } = ctx;
  const unread = new Set(view.notices.filter((n) => n.kind === "message" && !n.read).map((n) => n.href));
  const threads = [...view.threads].sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));

  return (
    <FamilyShell ctx={ctx} title="Messages" current="/p/messages">
      <div className="space-y-6">
        <PageHead
          title="Messages"
          lead="Write to our team about classes, schedules or fees. We reply within 2 working days. For anything urgent, call or WhatsApp us: the numbers are on the Help page."
          actions={
            <ButtonLink href="/p/messages/new" variant="primary">
              New message
            </ButtonLink>
          }
        />
        {threads.length ? (
          <ul className="divide-y divide-rule rounded-card border border-rule">
            {threads.map((t) => {
              const last = t.messages.at(-1);
              const isNew = unread.has(`/p/messages/${t.id}`);
              return (
                <li key={t.id}>
                  <Link href={`/p/messages/${t.id}`} className={cn("flex min-h-16 flex-col gap-0.5 px-4 py-3 transition-colors duration-(--duration-micro) ease-riwaq hov:bg-surface-2 sm:px-5", isNew && "bg-tint")}>
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="min-w-0 font-medium break-words text-ink">{t.subject}</span>
                      <span className="text-ui-sm text-ink-muted">{last ? dateIn(new Date(last.at), zone) : ""}</span>
                    </span>
                    <span className="line-clamp-1 text-ui text-ink-body">
                      {isNew ? <span className="mr-2 inline-flex rounded-chip bg-info-tint px-2 text-ui-sm font-medium text-info">New reply</span> : null}
                      {last ? `${last.from === "admin" ? "Our team" : "You"}: ${last.text}` : ""}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty action={<Link href="/p/messages/new" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">Write your first message</Link>}>No messages yet.</Empty>
        )}
      </div>
    </FamilyShell>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { MessageForm, ReplyForm } from "@/components/family/MessageForms";
import { Saved } from "@/components/family/fields";
import { MarkSeen } from "@/components/family/small-forms";
import { AttachmentLine, Empty, MoreLink, PageHead, PreviewNote } from "@/components/family/ui";
import { dateIn, shortDayIn, timeWithZone } from "@/components/portal/format";
import { ButtonLink } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

/*
 * Messages with our team, for the family (/p/messages) and the adult learner
 * (/s/messages) (plan §4.2, §4.3; owner answer 7): there is no teacher
 * inbox; our team answers and passes on what a teacher needs. The stated
 * reply time; newest conversation first; a reply from the team not yet read
 * is marked New. A message can carry one attachment (Batch 4): on the
 * preview only its name, size and type are kept, never the file.
 */

export async function MessagesScreen({ area }: { area: PortalArea }) {
  const ctx = await portalContext(area, `/${area}/messages`);
  const { view, zone } = ctx;
  const b = ctx.base;
  const unread = new Set(view.notices.filter((n) => n.kind === "message" && !n.read).map((n) => n.href));
  const threads = [...view.threads].sort((a, b) => (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));

  return (
    <FamilyShell ctx={ctx} title="Messages" current={`${b}/messages`}>
      <div className="space-y-6">
        <PageHead
          title="Messages"
          lead={
            ctx.area === "s"
              ? "Write to our team about your classes, your schedule or fees. We reply within 2 working days. For anything urgent, call or WhatsApp us: the numbers are on the Help page."
              : "Write to our team about classes, schedules or fees. We reply within 2 working days. For anything urgent, call or WhatsApp us: the numbers are on the Help page."
          }
          actions={
            <ButtonLink href={`${b}/messages/new`} variant="primary">
              New message
            </ButtonLink>
          }
        />
        {threads.length ? (
          <ul className="divide-y divide-rule rounded-card border border-rule">
            {threads.map((t) => {
              const last = t.messages.at(-1);
              const isNew = unread.has(`${b}/messages/${t.id}`);
              return (
                <li key={t.id}>
                  <Link href={`${b}/messages/${t.id}`} className={cn("flex min-h-16 flex-col gap-0.5 px-4 py-3 transition-colors duration-(--duration-micro) ease-riwaq hov:bg-surface-2 sm:px-5", isNew && "bg-tint")}>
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
          <Empty
            action={
              <Link href={`${b}/messages/new`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
                Write your first message
              </Link>
            }
          >
            No messages yet.
          </Empty>
        )}
      </div>
    </FamilyShell>
  );
}

export async function NewMessageScreen({ area, sp }: { area: PortalArea; sp: Record<string, string | string[] | undefined> }) {
  const ctx = await portalContext(area, `/${area}/messages/new`);
  const { view, zone } = ctx;
  const b = ctx.base;
  const self = ctx.area === "s";
  // The learner writes about herself; a parent may name one child. Both are looked up in the person's own view only.
  const child = self ? view.children[0] : view.children.find((c) => c.id === sp.child);
  const session = child ? view.sessions.find((s) => s.id === sp.class && s.studentId === child.id) : undefined;
  let subject: string | undefined;
  let text: string | undefined;
  if (child && session) {
    const when = `${shortDayIn(new Date(session.startsAt), zone)} at ${timeWithZone(new Date(session.startsAt), zone)}`;
    subject = `Problem with the class on ${shortDayIn(new Date(session.startsAt), zone)}`;
    text = self ? `About my class on ${when} (${session.minutes} min): ` : `About ${child.firstName}’s class on ${when} (${session.minutes} min): `;
  } else if (sp.topic === "billing") subject = "A question about fees";
  else if (sp.topic === "course" && self) subject = "A question about my course";

  return (
    <FamilyShell ctx={ctx} title="New message" current={`${b}/messages`}>
      <div className="max-w-form space-y-6">
        <MoreLink href={`${b}/messages`}>All messages</MoreLink>
        <PageHead
          title={session ? "Report a problem" : "New message"}
          lead={
            self
              ? "It goes to our team, who reply within 2 working days and pass on anything your teacher needs to know."
              : "It goes to our team, who reply within 2 working days and pass on anything your child’s teacher needs to know."
          }
        />
        <MessageForm kids={self ? [] : view.children} child={self ? undefined : child?.id} subject={subject} text={text} area={ctx.area} preview={ctx.preview} />
      </div>
    </FamilyShell>
  );
}

export async function ThreadScreen({ area, thread, sent }: { area: PortalArea; thread: string; sent: boolean }) {
  const ctx = await portalContext(area, `/${area}/messages/${thread}`);
  const { view, zone } = ctx;
  const b = ctx.base;
  const t = view.threads.find((x) => x.id === thread);
  if (!t) notFound();
  const seen = view.notices.filter((n) => n.kind === "message" && !n.read && n.href === `${b}/messages/${t.id}`).map((n) => n.id);

  return (
    <FamilyShell ctx={ctx} title="Messages" current={`${b}/messages`}>
      <div className="max-w-form space-y-6">
        <MoreLink href={`${b}/messages`}>All messages</MoreLink>
        <h1 className="font-display text-heading-xl font-medium text-balance break-words text-ink">{t.subject}</h1>
        {sent ? (
          <div role="status" className="space-y-2">
            <Saved>Sent to our team. We reply within 2 working days.</Saved>
            {ctx.preview ? (
              <PreviewNote>
                {ctx.area === "s"
                  ? "Preview: nothing was emailed. Our team sees your message in their inbox and on your account’s page while you stay in this browser session."
                  : "Preview: nothing was emailed. Our team sees your message in their inbox and on your family’s page while you stay in this browser session."}
              </PreviewNote>
            ) : null}
          </div>
        ) : null}
        <ol className="space-y-3">
          {t.messages.map((m) => (
            <li key={m.id} className={cn("rounded-card px-4 py-3", m.from === "admin" ? "mr-6 bg-surface-2 sm:mr-16" : "ml-6 border border-rule sm:ml-16")}>
              <p className="text-ui-sm text-ink-muted">
                {m.from === "admin" ? "Ilm-Ul-Quran USA team" : "You"} · {dateIn(new Date(m.at), zone)}, {timeWithZone(new Date(m.at), zone)}
              </p>
              <p className="mt-1 text-body whitespace-pre-wrap text-ink">{m.text}</p>
              <AttachmentLine file={m.attachment} preview={ctx.preview} />
            </li>
          ))}
        </ol>
        <ReplyForm threadId={t.id} area={ctx.area} preview={ctx.preview} />
        <MarkSeen ids={seen} area={ctx.area} />
      </div>
    </FamilyShell>
  );
}


import Link from "next/link";
import { ActionForm, Field, inputClass } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta, flatParams, type SearchParams } from "@/components/admin/AdminPage";
import { when } from "@/components/admin/format";
import { PageHeader } from "@/components/admin/Panel";
import { HomeworkHandIns } from "@/components/admin/HomeworkHandIns";
import { StatusChip } from "@/components/admin/StatusChip";
import { AttachmentLine } from "@/components/family/ui";
import { cn } from "@/lib/cn";

/*
 * /a/messages: parents' messages (owner answer 7: they come to the admin,
 * there is no teacher inbox). Threads, unread first, and the open thread
 * with a reply box. Below them, homework adult learners handed in: it comes
 * to our team the same way (owner, 2 Dec 2026). In the preview a reply is kept for the session; nothing
 * is sent to anyone.
 */

export const instant = false;
export const metadata = adminMeta("Messages", "/a/messages");

export default async function MessagesPage({ searchParams }: SearchParams) {
  const params = await flatParams(searchParams);
  const ctx = await adminContext("/a/messages");
  const s = ctx.snap;
  const unread = (t: (typeof s.threads)[number]) => t.messages.at(-1)?.from === "parent" && t.readUpTo !== t.messages.at(-1)?.id;
  const threads = [...s.threads].sort((a, b) => Number(unread(b)) - Number(unread(a)) || (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""));
  const open = threads.find((t) => t.id === params.thread) ?? threads[0];
  const family = (id: string) => s.families.find((f) => f.id === id);

  return (
    <AdminShell ctx={ctx} title="Messages" current="/a/messages">
      <PageHeader title="Messages" lead="Messages from parents and adult learners. We aim to reply within 2 working days." />
      {threads.length === 0 ? (
        <p className="rounded-card border border-rule px-6 py-12 text-center text-body text-ink-body">No messages yet.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
          <nav aria-label="Conversations">
            <ul className="divide-y divide-rule rounded-card border border-rule">
              {threads.map((t) => {
                const last = t.messages.at(-1);
                return (
                  <li key={t.id}>
                    <Link href={`/a/messages?thread=${t.id}#thread-title`} aria-current={open?.id === t.id ? "true" : undefined} className={cn("block min-h-11 px-4 py-3 hov:bg-surface-2", open?.id === t.id && "bg-tint")}>
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{family(t.familyId)?.guardianName ?? "Family"}</span>
                        {unread(t) ? <StatusChip status="new" label="New" /> : null}
                      </span>
                      <span className="block text-ui text-ink-body">{t.subject}</span>
                      <span className="block text-ui-xs text-ink-muted">{when(last?.at)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          {open ? (
            <section aria-labelledby="thread-title" className="rounded-card border border-rule p-5">
              <h2 id="thread-title" className="scroll-mt-24 font-display text-heading-md break-words text-ink">
                {open.subject}
              </h2>
              <p className="text-ui [overflow-wrap:anywhere] text-ink-muted">
                {family(open.familyId)?.guardianName} · {family(open.familyId)?.email} ·{" "}
                <Link href={`/a/billing/families/${open.familyId}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
                  Family billing
                </Link>
              </p>
              <ol className="mt-4 space-y-3">
                {open.messages.map((m) => (
                  <li key={m.id} className={cn("max-w-prose rounded-card px-4 py-3", m.from === "admin" ? "ml-auto bg-surface" : "bg-surface-2")}>
                    <p className="text-ui-xs text-ink-muted">
                      {m.name} · {when(m.at)}
                    </p>
                    <p className="mt-1 text-body whitespace-pre-wrap text-ink">{m.text}</p>
                    <AttachmentLine file={m.attachment} preview={ctx.preview} />
                  </li>
                ))}
              </ol>
              <ActionForm hidden={{ k: "message.reply", threadId: open.id }} submit="Send reply" variant="primary" resetOnDone done={ctx.preview ? "Reply saved. Preview: nothing was sent." : "Reply sent."} className="mt-6">
                <Field label="Reply">
                  <textarea name="text" rows={4} required className={inputClass} />
                </Field>
              </ActionForm>
            </section>
          ) : null}
        </div>
      )}
      <section aria-labelledby="homework-title" className="mt-8 rounded-card border border-rule p-5">
        <h2 id="homework-title" className="font-display text-heading-md font-medium text-ink">
          Homework handed in
        </h2>
        <p className="mt-1 text-ui text-ink-body">From adult learners, and from parents for their children. It comes to our team, like a message.</p>
        <div className="mt-4">
          <HomeworkHandIns snap={s} preview={ctx.preview} />
        </div>
      </section>
    </AdminShell>
  );
}

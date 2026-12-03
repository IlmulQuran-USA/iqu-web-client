import Link from "next/link";
import { learnerContext, learnerMeta, FamilyShell } from "@/components/family/context";
import { HomeworkForm } from "@/components/family/LearnerForms";
import { Saved } from "@/components/family/fields";
import { AttachmentLine, Empty, MoreLink, PageHead, PreviewNote, Section } from "@/components/family/ui";
import { dateIn } from "@/components/portal/format";
import { dayText } from "@/lib/family/billing";
import { cn } from "@/lib/cn";
import { homeworkWith, recentHomework, type HomeworkItem } from "@/lib/family/learner";
import { ymdIn } from "@/lib/family/view";

/*
 * /s/homework (spec §7D.3; plan §4.2): Due / Submitted / Reviewed (the tab
 * lives in the URL). A due item opens its answer form: text, a file (a photo
 * of written work, or a recording), or both; the file's name, size and type
 * only on the preview (src/components/family/Attach.tsx). Handed-in work
 * shows what she sent; reviewed work shows her teacher's note. Homework is
 * part of the SOURCE PENDING progress contract. A handed-in answer goes to
 * our team, like a message (owner, 2 Dec 2026; answer 7).
 */

export const instant = false;
export const metadata = learnerMeta("Homework", "/s/homework", "Homework from your teacher: to do, handed in and checked.");

const TABS = [
  { key: "due", label: "To do" },
  { key: "submitted", label: "Handed in" },
  { key: "reviewed", label: "Checked" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default async function HomeworkPage({ searchParams }: PageProps<"/s/homework">) {
  const ctx = await learnerContext("/s/homework");
  const { zone, data, learner } = ctx;
  const sp = await searchParams;
  const progress = await data.progress.forStudent(learner.student.id);
  // Handed-in and checked work: the last month only (W-STU-05.4).
  const all = recentHomework(homeworkWith(progress?.homework ?? [], learner.submissions), ymdIn(zone, new Date()));
  const tab: Tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as Tab) : "due";
  const items = all.filter((h) => h.status === tab);
  const count = (k: Tab) => all.filter((h) => h.status === k).length;
  // One answer form at a time (its fields and error links stay unique): the item asked for, or the first due.
  const sent = tab === "submitted" && all.some((h) => h.id === sp.sent && h.submission) ? all.find((h) => h.id === sp.sent) : null;
  const open = tab === "due" ? (items.find((h) => h.id === sp.item) ?? items[0] ?? null) : null;

  return (
    <FamilyShell ctx={ctx} title="Homework" current="/s/homework">
      <div className="space-y-6">
        <PageHead title="Homework" lead="Your teacher sets homework after class. Hand it in here before the next class." />
        {ctx.preview && all.length ? <PreviewNote>Preview: sample homework. Where homework comes from, and where your answers go, is still being decided. Nothing you hand in is sent to anyone.</PreviewNote> : null}

        <nav aria-label="Homework">
          <ul className="flex flex-wrap gap-2">
            {TABS.map((t) => (
              <li key={t.key}>
                <Link
                  href={t.key === "due" ? "/s/homework" : `/s/homework?tab=${t.key}`}
                  aria-current={tab === t.key ? "page" : undefined}
                  className={cn("inline-flex min-h-11 items-center gap-2 rounded-pill border px-4 text-ui font-medium", tab === t.key ? "border-ink bg-tint text-ink" : "border-rule text-ink-body hov:border-ink")}
                >
                  {t.label}
                  <span className="text-ink-muted tabular-nums">{count(t.key)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {sent ? (
          <div role="status">
            <Saved>
              “{sent.title}” is handed in.{ctx.preview ? " Preview: it is kept for this session, and nothing was sent." : " It has gone to our team."}
            </Saved>
          </div>
        ) : null}

        {tab !== "due" && items.length ? (
          <div className="flex flex-wrap items-center gap-x-4">
            <p className="text-ui text-ink-muted">Showing the last month.</p>
            <MoreLink href="/s/reports">Older work: monthly reports</MoreLink>
          </div>
        ) : null}

        {items.length === 0 ? (
          <Empty>{tab === "due" ? "Nothing to do right now. New homework shows here after class." : tab === "submitted" ? "Nothing handed in in the last month." : "Checked homework from the last month, with your teacher’s notes, shows here."}</Empty>
        ) : (
          <ul className="space-y-4">
            {items.map((h) => (
              <li key={h.id} id={h.id} className="scroll-mt-24">
                <Item h={h} zone={zone} preview={ctx.preview} open={open?.id === h.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </FamilyShell>
  );
}

function Item({ h, zone, preview, open }: { h: HomeworkItem; zone: string; preview: boolean; open: boolean }) {
  return (
    <Section title={h.title} id={`${h.id}-card`}>
      <p className="-mt-2 text-ui-sm text-ink-muted">Due {dayText(h.due)}</p>
      <p className="mt-2 max-w-measure text-body text-ink-body">{h.detail}</p>

      {h.submission ? (
        <div className="mt-4 rounded-card bg-surface-2 p-4">
          <p className="text-ui text-ink-muted">You handed this in on {dateIn(new Date(h.submission.at), zone)}</p>
          {h.submission.text ? <p className="mt-1 max-w-measure text-ui break-words whitespace-pre-line text-ink">{h.submission.text}</p> : null}
          <AttachmentLine file={h.submission.file} preview={preview} />
        </div>
      ) : h.status === "submitted" ? (
        <p className="mt-4 text-ui text-ink-body">Handed in. It has gone to our team.</p>
      ) : null}

      {h.feedback ? <p className="mt-4 max-w-measure rounded-card bg-surface-2 px-4 py-3 text-ui text-ink-body">Your teacher’s note: {h.feedback}</p> : null}

      {h.status === "due" ? (
        open ? (
          <div className="mt-5 border-t border-rule pt-5">
            <HomeworkForm homeworkId={h.id} title={h.title} preview={preview} />
          </div>
        ) : (
          <div className="mt-2">
            <MoreLink href={`/s/homework?item=${h.id}#${h.id}`}>
              Hand it in<span className="sr-only">: {h.title}</span>
            </MoreLink>
          </div>
        )
      ) : null}
    </Section>
  );
}

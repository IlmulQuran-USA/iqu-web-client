import { Bell, CalendarClock, CircleAlert, MessageSquare, NotebookText, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { MarkAllRead } from "@/components/family/small-forms";
import { Empty, PageHead } from "@/components/family/ui";
import { dateIn } from "@/components/portal/format";
import type { NotifyEvent } from "@/data/contracts/family";
import { cn } from "@/lib/cn";

/*
 * The bell's list, for the family (/p/notifications) and the adult learner
 * (/s/notifications) (spec §7D.7; plan §4.2, §4.3). Class changes, missed
 * classes, payments, reports and replies from our team, newest first;
 * unread ones are marked in words as well as colour. "Mark all as read"
 * keeps the change for the session.
 */

const ICON: Record<NotifyEvent, LucideIcon> = { class_change: CalendarClock, missed_class: CircleAlert, payment: Wallet, report: NotebookText, message: MessageSquare };

export async function NotificationsScreen({ area }: { area: PortalArea }) {
  const ctx = await portalContext(area, `/${area}/notifications`);
  const { view, zone } = ctx;
  const unread = view.notices.filter((n) => !n.read).length;

  return (
    <FamilyShell ctx={ctx} title="Notifications" current={`${ctx.base}/notifications`}>
      <div className="max-w-form space-y-6">
        <PageHead title="Notifications" lead={unread ? `${unread} new` : "You’re all caught up."} actions={view.notices.length ? <MarkAllRead disabled={!unread} area={ctx.area} /> : null} />
        {view.notices.length ? (
          <ul className="divide-y divide-rule rounded-card border border-rule">
            {view.notices.map((n) => {
              const Icon = ICON[n.kind] ?? Bell;
              const body = (
                <>
                  <Icon aria-hidden="true" strokeWidth={1.5} className={cn("mt-0.5 size-5 shrink-0", n.read ? "text-ink-muted" : "text-accent-strong")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-body", n.read ? "text-ink-body" : "font-medium text-ink")}>
                      {n.read ? null : <span className="sr-only">New: </span>}
                      {n.title}
                    </span>
                    <span className="block text-ui text-ink-body">{n.text}</span>
                    <span className="block text-ui-sm text-ink-muted">{dateIn(new Date(n.at), zone)}</span>
                  </span>
                  {n.read ? null : (
                    <span aria-hidden="true" className="shrink-0 self-start rounded-chip bg-info-tint px-2 py-0.5 text-ui-sm font-medium text-info">
                      New
                    </span>
                  )}
                </>
              );
              return (
                <li key={n.id} className={cn("first:rounded-t-card last:rounded-b-card", !n.read && "bg-tint")}>
                  {n.href ? (
                    <Link href={n.href} className="flex min-h-16 gap-3 rounded-[inherit] px-4 py-3 transition-colors duration-(--duration-micro) ease-riwaq hov:bg-surface-2 sm:px-5">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex gap-3 px-4 py-3 sm:px-5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>Nothing yet. Class changes, payments, reports and replies from our team show here.</Empty>
        )}
      </div>
    </FamilyShell>
  );
}

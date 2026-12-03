import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CalendarClock,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  Flag,
  Gift,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Hourglass,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  MoreHorizontal,
  NotebookPen,
  NotebookText,
  MessagesSquare,
  ScrollText,
  Search,
  Settings,
  TicketPercent,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions/auth";
import { Logo } from "@/components/layout/Logo";
import type { Area } from "@/lib/auth/access";
import { cn } from "@/lib/cn";

/**
 * The portal shell for every role (spec §7D.1; plan §8):
 *   - sidebar 264 px on --surface from lg, with only the destinations that
 *     exist for this role (each batch adds its own), help and sign out;
 *   - topbar 64 px: the area, the page title, the "Preview · sample data"
 *     label on dev (owner answer 2), the account;
 *   - content up to 1200 px with 32 px padding;
 *   - phones: the topbar keeps the bell, the account and sign out. A role
 *     whose items are marked as tabs (the family: parents mostly use phones)
 *     gets a bottom tab bar with "More" for the rest; a role with up to five
 *     destinations gets them all as tabs; the admin gets a menu.
 *   - the family's children are their own group in the sidebar (extraNav).
 * Sign out is a form POST (a server action), never a link.
 */

export type NavItem = { label: string; href: string; icon: LucideIcon; group?: string; /** On the phone tab bar. */ tab?: boolean; /** A count shown beside the label (the admin's open flags). */ count?: number };

/** Built destinations per area. The admin's (Batch 2) are grouped by daily use (plan §4.5). */
export const AREA_NAV: Record<Area, NavItem[]> = {
  a: [
    { label: "Live board", href: "/a/live", icon: Activity, group: "Today" },
    { label: "Flags", href: "/a/flags", icon: Flag, group: "Today" },
    { label: "Overview", href: "/a/overview", icon: LayoutDashboard, group: "Today" },
    { label: "Messages", href: "/a/messages", icon: MessageSquare, group: "Today" },
    { label: "Enrollments", href: "/a/registrations", icon: ClipboardList, group: "Enrollment" },
    { label: "Review queue", href: "/a/review", icon: ListChecks, group: "Enrollment" },
    { label: "Students", href: "/a/students", icon: Users, group: "Enrollment" },
    { label: "Scholarships", href: "/a/scholarships", icon: HeartHandshake, group: "Enrollment" },
    { label: "Waitlist", href: "/a/waitlist", icon: Hourglass, group: "Enrollment" },
    { label: "Applications", href: "/a/applications", icon: UserPlus, group: "Enrollment" },
    { label: "Instructors", href: "/a/instructors", icon: GraduationCap, group: "Teaching" },
    { label: "Courses", href: "/a/courses", icon: BookOpen, group: "Teaching" },
    { label: "Student billing", href: "/a/billing", icon: Wallet, group: "Billing" },
    { label: "Payments", href: "/a/billing/payments", icon: CreditCard, group: "Billing" },
    { label: "Payouts", href: "/a/billing/payouts", icon: Landmark, group: "Billing" },
    { label: "Billing reports", href: "/a/billing/reports", icon: FileSpreadsheet, group: "Billing" },
    { label: "Coupons", href: "/a/coupons", icon: TicketPercent, group: "Billing" },
    { label: "Zakat & discounts", href: "/a/discounts", icon: HandCoins, group: "Billing" },
    { label: "Donations", href: "/a/donations", icon: Gift, group: "Giving" },
    { label: "Student report", href: "/a/reports/students", icon: BarChart3, group: "Reports" },
    { label: "Teacher report", href: "/a/reports/teachers", icon: BarChart3, group: "Reports" },
    { label: "Feedback", href: "/a/feedback", icon: MessagesSquare, group: "More" },
    { label: "Audit log", href: "/a/audit", icon: ScrollText, group: "More" },
    { label: "Settings", href: "/a/settings", icon: Settings, group: "More" },
  ],
  // The teacher (Batch 5; owner answer 6): schedule, students and progress only. Short, plain labels.
  t: [
    { label: "Today", href: "/t/today", icon: CalendarClock },
    { label: "Week", href: "/t/schedule", icon: CalendarDays },
    { label: "Students", href: "/t/students", icon: Users },
    { label: "Settings", href: "/t/settings", icon: Settings },
  ],
  // The family (Batch 3): the four everyday places are phone tabs; the rest sit under More.
  p: [
    { label: "Overview", href: "/p/overview", icon: LayoutDashboard, tab: true },
    { label: "Attendance", href: "/p/attendance", icon: CalendarDays, tab: true },
    { label: "Billing", href: "/p/billing", icon: Wallet, tab: true },
    { label: "Messages", href: "/p/messages", icon: MessageSquare, tab: true },
    { label: "Reports", href: "/p/reports", icon: NotebookText },
    { label: "Notifications", href: "/p/notifications", icon: Bell },
    { label: "Settings", href: "/p/settings", icon: Settings },
  ],
  // The adult learner (Batch 4): the plan's phone tabs (Overview, Schedule, Progress, Homework); the rest under More.
  s: [
    { label: "Overview", href: "/s/overview", icon: LayoutDashboard, tab: true, group: "Learning" },
    { label: "Schedule", href: "/s/schedule", icon: CalendarDays, tab: true, group: "Learning" },
    { label: "Course and teacher", href: "/s/course", icon: BookOpen, group: "Learning" },
    { label: "Progress", href: "/s/progress", icon: TrendingUp, tab: true, group: "Learning" },
    { label: "Homework", href: "/s/homework", icon: NotebookPen, tab: true, group: "Learning" },
    { label: "Reports", href: "/s/reports", icon: NotebookText, group: "Learning" },
    { label: "Certificates", href: "/s/certificates", icon: Award, group: "Learning" },
    { label: "Messages", href: "/s/messages", icon: MessageSquare, group: "Your account" },
    { label: "Billing", href: "/s/billing", icon: Wallet, group: "Your account" },
    { label: "Feedback", href: "/s/feedback", icon: MessagesSquare, group: "Your account" },
    { label: "Notifications", href: "/s/notifications", icon: Bell, group: "Your account" },
    { label: "Settings", href: "/s/settings", icon: Settings, group: "Your account" },
  ],
};

export const AREA_NAME: Record<Area, string> = { a: "Admin", t: "Teacher portal", p: "Parent portal", s: "Student portal" };

export function AppShell({
  area,
  title,
  current,
  account,
  preview,
  extraNav = [],
  bell,
  admin,
  children,
}: {
  area: Area;
  title: string;
  /** The current page's href, for aria-current. */
  current: string;
  account: { name: string; email: string };
  /** Mock data: shows the "Preview · sample data" label. */
  preview: boolean;
  /** More destinations for this person (the family's children). */
  extraNav?: NavItem[];
  /** The notifications bell: where it goes and how many are unread. */
  bell?: { href: string; unread: number };
  /** The admin's top bar (plan §4.5): the global search box and the open-flags count on Flags. */
  admin?: { openFlags: number };
  children: ReactNode;
}) {
  const nav = [...AREA_NAV[area], ...extraNav].map((i) => (admin && i.href === "/a/flags" ? { ...i, count: admin.openFlags } : i));
  // Phones: the items marked as tabs plus More; else up to five destinations as tabs; more (the admin) as a menu in the top bar.
  const marked = nav.filter((i) => i.tab);
  const tabItems = marked.length ? marked : nav.length > 1 && nav.length <= 5 ? nav : [];
  const moreItems = marked.length ? nav.filter((i) => !i.tab) : [];
  const tabs = tabItems.length > 0;
  const menu = !tabs && nav.length > 5;
  const help = area === "p" ? "/p/help" : area === "s" ? "/s/help" : "/faq";
  return (
    <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[16.5rem_1fr]">
      <a
        href="#portal-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-button focus:bg-paper focus:px-4 focus:py-3"
      >
        Skip to content
      </a>

      <div className="hidden border-r border-rule bg-surface lg:block print:hidden">
        {/* py-2 + a 56 px logo row: the row still ends at 64 px, level with the top bar, and nothing sits flush on the panel's edge. */}
        <aside className="sticky top-0 flex h-dvh flex-col py-2">
          <div className="flex h-14 items-center px-5">
            <Logo />
          </div>
          <nav aria-label={AREA_NAME[area]} className="flex-1 overflow-y-auto px-3 py-4">
            <NavList nav={nav} current={current} />
          </nav>
          <div className="border-t border-rule px-3 py-4">
            <p className="px-3 text-ui font-medium text-ink">{account.name}</p>
            <p className="truncate px-3 text-ui-xs text-ink-muted">{account.email}</p>
            <ul className="mt-3 flex flex-col gap-1">
              <li>
                <SideLink item={{ label: "Help", href: help, icon: LifeBuoy }} current={current === help} />
              </li>
              <li>
                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex min-h-11 w-full items-center gap-3 rounded-button px-3 text-body font-medium text-ink-body transition-colors duration-(--duration-micro) ease-riwaq hov:bg-paper/70 hov:text-ink"
                  >
                    <LogOut aria-hidden="true" strokeWidth={1.5} className="size-5 shrink-0 text-ink-muted" />
                    Sign out
                  </button>
                </form>
              </li>
            </ul>
          </div>
        </aside>
      </div>

      <div className={cn("flex min-w-0 flex-col", tabs && "pb-20 lg:pb-0")}>
        <header className="sticky top-0 z-30 border-b border-rule bg-paper print:hidden">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="lg:hidden">
                <Logo />
              </span>
              <p className="hidden min-w-0 truncate text-ui text-ink-muted sm:block">
                {AREA_NAME[area]} · <span className="font-medium text-ink">{title}</span>
              </p>
            </div>
            {admin ? (
              <>
                <form action="/a/search" role="search" className="hidden md:block">
                  <label htmlFor="shell-search" className="sr-only">
                    Search students, families, teachers and IQU numbers
                  </label>
                  <span className="relative block">
                    <Search aria-hidden="true" strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" />
                    <input
                      id="shell-search"
                      name="q"
                      type="search"
                      placeholder="Search"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={80}
                      className="min-h-11 w-56 rounded-input border border-field-border bg-paper py-2 pr-3 pl-9 text-ui text-ink placeholder:text-ink-muted hov:border-ink xl:w-72"
                    />
                  </span>
                </form>
                <Link
                  href="/a/search"
                  aria-current={current === "/a/search" ? "page" : undefined}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-button text-ink transition-colors duration-(--duration-micro) ease-riwaq hov:bg-surface-2 md:hidden"
                >
                  <Search aria-hidden="true" strokeWidth={1.5} className="size-5" />
                  <span className="sr-only">Search</span>
                </Link>
              </>
            ) : null}
            {preview ? (
              <span className="hidden sm:contents">
                <PreviewTag />
              </span>
            ) : null}
            {bell ? (
              <Link
                href={bell.href}
                aria-current={current === bell.href ? "page" : undefined}
                className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-button text-ink transition-colors duration-(--duration-micro) ease-riwaq hov:bg-surface-2"
              >
                <Bell aria-hidden="true" strokeWidth={1.5} className="size-5" />
                {bell.unread ? (
                  <span aria-hidden="true" className="absolute top-1.5 right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-primary px-1 text-ui-xs font-medium text-on-primary tabular-nums">
                    {bell.unread > 9 ? "9+" : bell.unread}
                  </span>
                ) : null}
                <span className="sr-only">{bell.unread ? `Notifications, ${bell.unread} unread` : "Notifications"}</span>
              </Link>
            ) : null}
            {menu ? <MobileMenu nav={nav} current={current} label={AREA_NAME[area]} /> : null}
            <span
              aria-hidden="true"
              title={account.name}
              className="hidden size-9 shrink-0 items-center justify-center rounded-pill bg-surface font-display text-body font-semibold text-ink-body sm:flex lg:hidden"
            >
              {account.name.charAt(0)}
            </span>
            <form action={signOut} className="lg:hidden">
              <button
                type="submit"
                className="inline-flex size-11 items-center justify-center rounded-button text-ink transition-colors duration-(--duration-micro) ease-riwaq hov:bg-surface-2"
              >
                <LogOut aria-hidden="true" strokeWidth={1.5} className="size-5" />
                <span className="sr-only">Sign out ({account.name})</span>
              </button>
            </form>
          </div>
          {/* Phones: the label on its own strip, so the logo, bell, menu and sign-out fit in the bar at 375 px. */}
          {preview ? (
            <div className="flex justify-center border-t border-rule py-1 sm:hidden">
              <PreviewTag />
            </div>
          ) : null}
        </header>

        <main id="portal-main" className="mx-auto w-full max-w-300 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      {tabs ? (
        <nav
          aria-label={AREA_NAME[area]}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
        >
          <ul className="grid" style={{ gridTemplateColumns: `repeat(${Math.min(tabItems.length + (moreItems.length ? 1 : 0), 5)}, minmax(0, 1fr))` }}>
            {tabItems.slice(0, 5).map((item) => {
              const Icon = item.icon;
              const active = isCurrent(item.href, current);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn("flex min-h-14 flex-col items-center justify-center gap-1 text-ui-xs font-medium", active ? "text-ink" : "text-ink-muted")}
                  >
                    <Icon aria-hidden="true" strokeWidth={1.5} className={cn("size-5", active && "text-accent-strong")} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
            {moreItems.length ? (
              <li>
                <MoreMenu items={[...moreItems, { label: "Help", href: help, icon: LifeBuoy }]} current={current} />
              </li>
            ) : null}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}

/** Dev only (owner answer 2): mock families must never be mistaken for real ones in a screenshot. */
function PreviewTag() {
  return (
    <span className="inline-flex min-h-7 shrink-0 items-center rounded-chip bg-info-tint px-2.5 text-ui-xs font-medium text-info">
      Preview · sample data
    </span>
  );
}

function SideLink({ item, current = false }: { item: NavItem; current?: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center gap-3 rounded-button px-3 text-body font-medium transition-colors duration-(--duration-micro) ease-riwaq",
        current ? "bg-paper text-ink shadow-card" : "text-ink-body hov:bg-paper/70 hov:text-ink",
      )}
    >
      <Icon aria-hidden="true" strokeWidth={1.5} className={cn("size-5 shrink-0", current ? "text-accent-strong" : "text-ink-muted")} />
      {item.label}
      {item.count ? (
        <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-pill bg-warning-tint px-1.5 text-ui-xs font-medium text-warning tabular-nums">
          {item.count}
          <span className="sr-only"> open</span>
        </span>
      ) : null}
    </Link>
  );
}

/** The navigation list; grouped (the admin) when its items carry a group. */
function NavList({ nav, current }: { nav: NavItem[]; current: string }) {
  const groups = [...new Set(nav.map((i) => i.group ?? ""))];
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => (
        <div key={g || "all"}>
          {g ? <p className="eyebrow px-3 pb-1">{g}</p> : null}
          <ul className="flex flex-col gap-0.5">
            {nav
              .filter((i) => (i.group ?? "") === g)
              .map((item) => (
                <li key={item.href}>
                  <SideLink item={item} current={isCurrent(item.href, current)} />
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** The current destination: an exact match, or the section a detail page belongs to (/a/registrations/IQU-9001). */
function isCurrent(href: string, current: string): boolean {
  return current === href || (current.startsWith(`${href}/`) && !["/a/billing"].includes(href));
}

/** The phone tab bar's last tab: the other destinations, opening upwards (no client code). */
function MoreMenu({ items, current }: { items: NavItem[]; current: string }) {
  const active = items.some((i) => isCurrent(i.href, current));
  return (
    <details className="group relative">
      <summary
        className={cn(
          "flex min-h-14 cursor-pointer list-none flex-col items-center justify-center gap-1 text-ui-xs font-medium [&::-webkit-details-marker]:hidden",
          active ? "text-ink" : "text-ink-muted",
        )}
      >
        <MoreHorizontal aria-hidden="true" strokeWidth={1.5} className={cn("size-5", active && "text-accent-strong")} />
        More
      </summary>
      <div className="absolute right-2 bottom-full z-40 mb-2 max-h-[70dvh] w-64 overflow-y-auto rounded-card border border-rule bg-paper p-2 shadow-card">
        <NavList nav={items} current={current} />
      </div>
    </details>
  );
}

/** Below lg, when a role has more than five destinations: a menu in the top bar (no client code). */
function MobileMenu({ nav, current, label }: { nav: NavItem[]; current: string; label: string }) {
  return (
    <details className="relative lg:hidden">
      <summary className="inline-flex size-11 cursor-pointer list-none items-center justify-center rounded-button text-ink hov:bg-surface-2 [&::-webkit-details-marker]:hidden">
        <Menu aria-hidden="true" strokeWidth={1.5} className="size-5" />
        <span className="sr-only">{label} menu</span>
      </summary>
      <nav aria-label={label} className="absolute right-0 z-40 mt-2 max-h-[70dvh] w-72 overflow-y-auto rounded-card border border-rule bg-paper p-3 shadow-card">
        <NavList nav={nav} current={current} />
      </nav>
    </details>
  );
}

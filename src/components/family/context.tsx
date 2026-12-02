import { UserRound } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/components/portal/AppShell";
import { getData, type DataSource, type FamilyView, type LearnerView } from "@/data";
import { pageMetadata } from "@/lib/metadata";
import type { Viewer } from "@/lib/auth/viewer";
import { requireArea } from "@/lib/auth/viewer";

/*
 * Every family page starts here (portal Batch 3): the signed-in parent
 * (requireArea checks the role again on every page), and that family's own
 * view, by the family id in the session, never from the URL. A family that
 * no longer exists is a 404.
 *
 * Batch 4: the adult learner's pages start from learnerContext, the same
 * shape cut to her own student record (by the student id in her session).
 * The screens both portals share (billing, messages, notifications,
 * settings, help, reports) read `base` for their links and `learner` for
 * their words ("your tuition", not "your family's").
 */

export type PortalArea = "p" | "s";

export type FamilyContext = {
  viewer: Viewer;
  data: DataSource;
  view: FamilyView;
  zone: string;
  preview: boolean;
  unread: number;
  area: PortalArea;
  /** Where this portal's pages live: /p (the family) or /s (the adult learner). */
  base: "/p" | "/s";
  /** The adult learner's own view (Batch 4); null on the family's pages. */
  learner: LearnerView | null;
};

export async function familyContext(path: string): Promise<FamilyContext> {
  const viewer = await requireArea("p", path);
  const data = getData();
  const view = viewer.familyId ? await data.family.view(viewer.familyId) : null;
  if (!view) notFound();
  return { viewer, data, view, zone: view.profile.zone, preview: data.mode === "mock", unread: view.notices.filter((n) => !n.read).length, area: "p", base: "/p", learner: null };
}

/** The adult learner's pages (Batch 4): her own view only, by the student id in her session. */
export async function learnerContext(path: string): Promise<FamilyContext & { learner: LearnerView }> {
  const viewer = await requireArea("s", path);
  const data = getData();
  const view = viewer.studentId ? await data.family.learner(viewer.studentId) : null;
  if (!view || view.family.id !== viewer.familyId) notFound();
  return { viewer, data, view, zone: view.profile.zone, preview: data.mode === "mock", unread: view.notices.filter((n) => !n.read).length, area: "s", base: "/s", learner: view };
}

/** The context for a page both portals share: the area decides whose. */
export const portalContext = (area: PortalArea, path: string): Promise<FamilyContext> => (area === "s" ? learnerContext(path) : familyContext(path));

export const familyMeta = (title: string, path: string, description = "Your family’s classes, progress and billing at Ilm-Ul-Quran USA.") =>
  pageMetadata({ title, description, path, robots: { index: false, follow: false } });

export const learnerMeta = (title: string, path: string, description = "Your classes, progress and billing at Ilm-Ul-Quran USA.") =>
  pageMetadata({ title, description, path, robots: { index: false, follow: false } });

/** The portal shell for the family (the children as their own group) or the adult learner, with the bell. */
export function FamilyShell({ ctx, title, current, children }: { ctx: FamilyContext; title: string; current: string; children: ReactNode }) {
  const kids: NavItem[] = ctx.area === "p" ? ctx.view.children.map((c) => ({ label: c.firstName, href: `/p/children/${c.id}`, icon: UserRound, group: "Your children" })) : [];
  return (
    <AppShell
      area={ctx.area}
      title={title}
      current={current}
      account={{ name: ctx.view.profile.guardianName, email: ctx.viewer.email }}
      preview={ctx.preview}
      extraNav={kids}
      bell={{ href: `${ctx.base}/notifications`, unread: ctx.unread }}
    >
      {children}
    </AppShell>
  );
}

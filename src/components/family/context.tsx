import { UserRound } from "lucide-react";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/components/portal/AppShell";
import { getData, type DataSource, type FamilyView } from "@/data";
import { pageMetadata } from "@/lib/metadata";
import type { Viewer } from "@/lib/auth/viewer";
import { requireArea } from "@/lib/auth/viewer";

/*
 * Every family page starts here (portal Batch 3): the signed-in parent
 * (requireArea checks the role again on every page), and that family's own
 * view, by the family id in the session, never from the URL. A family that
 * no longer exists is a 404.
 */

export type FamilyContext = { viewer: Viewer; data: DataSource; view: FamilyView; zone: string; preview: boolean; unread: number };

export async function familyContext(path: string): Promise<FamilyContext> {
  const viewer = await requireArea("p", path);
  const data = getData();
  const view = viewer.familyId ? await data.family.view(viewer.familyId) : null;
  if (!view) notFound();
  return { viewer, data, view, zone: view.profile.zone, preview: data.mode === "mock", unread: view.notices.filter((n) => !n.read).length };
}

export const familyMeta = (title: string, path: string, description = "Your family’s classes, progress and billing at Ilm-Ul-Quran USA.") =>
  pageMetadata({ title, description, path, robots: { index: false, follow: false } });

/** The portal shell for the family: the children as their own group, and the bell. */
export function FamilyShell({ ctx, title, current, children }: { ctx: FamilyContext; title: string; current: string; children: ReactNode }) {
  const kids: NavItem[] = ctx.view.children.map((c) => ({ label: c.firstName, href: `/p/children/${c.id}`, icon: UserRound, group: "Your children" }));
  return (
    <AppShell
      area="p"
      title={title}
      current={current}
      account={{ name: ctx.view.profile.guardianName, email: ctx.viewer.email }}
      preview={ctx.preview}
      extraNav={kids}
      bell={{ href: "/p/notifications", unread: ctx.unread }}
    >
      {children}
    </AppShell>
  );
}

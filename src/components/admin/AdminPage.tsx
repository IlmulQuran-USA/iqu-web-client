import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/metadata";

/** Admin page metadata: never indexed. */
export const adminMeta = (title: string, path: string) => pageMetadata({ title, description: `${title}: Ilm-Ul-Quran USA admin.`, path, robots: { index: false, follow: false } });
import { AppShell } from "@/components/portal/AppShell";
import { getData, type AdminSnapshot } from "@/data";
import { requireArea, type Viewer } from "@/lib/auth/viewer";

/*
 * Every admin page starts here (portal Batch 2): the signed-in admin (checked
 * again after the proxy), and one snapshot of the data with this session's
 * own changes applied.
 */

export type AdminContext = { viewer: Viewer; snap: AdminSnapshot; preview: boolean; billingAdmin: boolean };

export async function adminContext(path: string): Promise<AdminContext> {
  const viewer = await requireArea("a", path);
  const data = getData();
  const snap = await data.admin.snapshot();
  return { viewer, snap, preview: data.mode === "mock", billingAdmin: viewer.roles.includes("billing_admin") };
}

export function AdminShell({ ctx, title, current, children }: { ctx: AdminContext; title: string; current: string; children: ReactNode }) {
  return (
    <AppShell area="a" title={title} current={current} account={ctx.viewer} preview={ctx.preview} admin={{ openFlags: ctx.snap.flags.filter((f) => !f.resolved).length }}>
      {children}
    </AppShell>
  );
}

/** Next's search params as a flat map (the first value of each). */
export async function flatParams(sp: Promise<Record<string, string | string[] | undefined>>): Promise<Record<string, string | undefined>> {
  const raw = await sp;
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
}

export type SearchParams = { searchParams: Promise<Record<string, string | string[] | undefined>> };

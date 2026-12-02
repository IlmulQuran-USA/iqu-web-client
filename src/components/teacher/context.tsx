import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/portal/AppShell";
import { getData } from "@/data";
import type { DataSource } from "@/data/contracts";
import type { Viewer } from "@/lib/auth/viewer";
import { requireArea } from "@/lib/auth/viewer";
import { pageMetadata } from "@/lib/metadata";

/*
 * The teacher portal's page context (portal Batch 5). Every /t page starts
 * here: the teacher id comes from the session (never the URL), and every
 * read goes through data.teaching, the teacher's own slice
 * (src/data/contracts/teaching.ts). A teacher account without a teacher
 * record gets a 404, not someone else's view.
 */

export type TeacherContext = {
  viewer: Viewer;
  data: DataSource;
  teacherId: string;
  preview: boolean;
};

export async function teacherContext(path: string): Promise<TeacherContext> {
  const viewer = await requireArea("t", path);
  const data = getData();
  if (!viewer.teacherId) notFound();
  return {
    viewer,
    data,
    teacherId: viewer.teacherId,
    preview: data.mode === "mock",
  };
}

export const teacherMeta = (
  title: string,
  path: string,
  description = "Your classes and students at Ilm-Ul-Quran USA.",
) =>
  pageMetadata({
    title,
    description,
    path,
    robots: { index: false, follow: false },
  });

export function TeacherShell({
  ctx,
  title,
  current,
  children,
}: {
  ctx: TeacherContext;
  title: string;
  current: string;
  children: ReactNode;
}) {
  return (
    <AppShell
      area="t"
      title={title}
      current={current}
      account={ctx.viewer}
      preview={ctx.preview}
    >
      {children}
    </AppShell>
  );
}

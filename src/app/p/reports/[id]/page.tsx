import type { Metadata } from "next";
import { familyMeta } from "@/components/family/context";
import { ReportScreen } from "@/components/family/screens/ReportScreen";

/* /p/reports/[id] (shared with /s: src/components/family/screens/ReportScreen.tsx). */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/p/reports/[id]">): Promise<Metadata> {
  const { id } = await params;
  return familyMeta("Report", `/p/reports/${id}`);
}

export default async function ReportPage({ params }: PageProps<"/p/reports/[id]">) {
  return <ReportScreen area="p" id={(await params).id} />;
}

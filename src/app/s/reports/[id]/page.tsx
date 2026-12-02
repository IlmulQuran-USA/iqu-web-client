import type { Metadata } from "next";
import { learnerMeta } from "@/components/family/context";
import { ReportScreen } from "@/components/family/screens/ReportScreen";

/* /s/reports/[id]: the adult learner's own (the screen is shared with /p). */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/s/reports/[id]">): Promise<Metadata> {
  const { id } = await params;
  return learnerMeta("Report", `/s/reports/${id}`);
}

export default async function ReportPage({ params }: PageProps<"/s/reports/[id]">) {
  return <ReportScreen area="s" id={(await params).id} />;
}

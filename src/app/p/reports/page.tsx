import { familyMeta } from "@/components/family/context";
import { ReportsScreen } from "@/components/family/screens/ReportsScreen";

/* /p/reports (shared with /s: src/components/family/screens/ReportsScreen.tsx). */

export const instant = false;
export const metadata = familyMeta("Reports", "/p/reports");

export default async function ReportsPage({ searchParams }: PageProps<"/p/reports">) {
  return <ReportsScreen area="p" child={(await searchParams).child} />;
}

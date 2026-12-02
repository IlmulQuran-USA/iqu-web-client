import { learnerMeta } from "@/components/family/context";
import { ReportsScreen } from "@/components/family/screens/ReportsScreen";

/* /s/reports: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Reports", "/s/reports");

export default async function ReportsPage({ searchParams }: PageProps<"/s/reports">) {
  return <ReportsScreen area="s" child={(await searchParams).child} />;
}

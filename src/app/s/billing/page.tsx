import { learnerMeta } from "@/components/family/context";
import { BillingScreen } from "@/components/family/screens/BillingScreen";

/* /s/billing: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Billing", "/s/billing", "Your tuition, payments and receipts.");

export default async function BillingPage({ searchParams }: PageProps<"/s/billing">) {
  return <BillingScreen area="s" stateParam={(await searchParams).state} />;
}

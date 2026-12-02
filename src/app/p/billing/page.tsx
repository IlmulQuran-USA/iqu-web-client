import { familyMeta } from "@/components/family/context";
import { BillingScreen } from "@/components/family/screens/BillingScreen";

/* /p/billing: the family's billing (the screen is shared with /s/billing: src/components/family/screens/BillingScreen.tsx). */

export const instant = false;
export const metadata = familyMeta("Billing", "/p/billing", "Your family’s tuition, payments and receipts.");

export default async function BillingPage({ searchParams }: PageProps<"/p/billing">) {
  return <BillingScreen area="p" stateParam={(await searchParams).state} />;
}

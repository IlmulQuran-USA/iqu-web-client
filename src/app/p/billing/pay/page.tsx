import { familyMeta } from "@/components/family/context";
import { PayScreen } from "@/components/family/screens/PayScreen";

/* /p/billing/pay (the screen is shared with /s: src/components/family/screens/PayScreen.tsx). */

export const instant = false;
export const metadata = familyMeta("Pay now", "/p/billing/pay");

export default async function PayPage({ searchParams }: PageProps<"/p/billing/pay">) {
  return <PayScreen area="p" sp={await searchParams} />;
}

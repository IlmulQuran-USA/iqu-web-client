import { learnerMeta } from "@/components/family/context";
import { PayScreen } from "@/components/family/screens/PayScreen";

/* /s/billing/pay: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Pay now", "/s/billing/pay");

export default async function PayPage({ searchParams }: PageProps<"/s/billing/pay">) {
  return <PayScreen area="s" sp={await searchParams} />;
}

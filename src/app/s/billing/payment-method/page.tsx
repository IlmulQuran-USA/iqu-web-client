import { learnerMeta } from "@/components/family/context";
import { PaymentMethodScreen } from "@/components/family/screens/PaymentMethodScreen";

/* /s/billing/payment-method: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Payment method", "/s/billing/payment-method");

export default async function PaymentMethodPage({ searchParams }: PageProps<"/s/billing/payment-method">) {
  return <PaymentMethodScreen area="s" sp={await searchParams} />;
}

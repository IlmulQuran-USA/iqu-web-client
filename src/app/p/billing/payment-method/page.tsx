import { familyMeta } from "@/components/family/context";
import { PaymentMethodScreen } from "@/components/family/screens/PaymentMethodScreen";

/* /p/billing/payment-method (the screen is shared with /s: src/components/family/screens/PaymentMethodScreen.tsx). */

export const instant = false;
export const metadata = familyMeta("Payment method", "/p/billing/payment-method");

export default async function PaymentMethodPage({ searchParams }: PageProps<"/p/billing/payment-method">) {
  return <PaymentMethodScreen area="p" sp={await searchParams} />;
}

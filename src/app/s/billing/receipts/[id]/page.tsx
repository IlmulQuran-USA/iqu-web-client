import type { Metadata } from "next";
import { learnerMeta } from "@/components/family/context";
import { ReceiptScreen } from "@/components/family/screens/ReceiptScreen";

/* /s/billing/receipts/[id]: the adult learner's own (the screen is shared with /p). */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/s/billing/receipts/[id]">): Promise<Metadata> {
  const { id } = await params;
  return learnerMeta("Receipt", `/s/billing/receipts/${id}`);
}

export default async function ReceiptPage({ params }: PageProps<"/s/billing/receipts/[id]">) {
  return <ReceiptScreen area="s" id={(await params).id} />;
}

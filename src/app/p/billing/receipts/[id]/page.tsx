import type { Metadata } from "next";
import { familyMeta } from "@/components/family/context";
import { ReceiptScreen } from "@/components/family/screens/ReceiptScreen";

/* /p/billing/receipts/[id] (the screen is shared with /s: src/components/family/screens/ReceiptScreen.tsx). */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/p/billing/receipts/[id]">): Promise<Metadata> {
  const { id } = await params;
  return familyMeta("Receipt", `/p/billing/receipts/${id}`);
}

export default async function ReceiptPage({ params }: PageProps<"/p/billing/receipts/[id]">) {
  return <ReceiptScreen area="p" id={(await params).id} />;
}

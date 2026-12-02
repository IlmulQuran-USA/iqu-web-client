import type { Metadata } from "next";
import { familyMeta } from "@/components/family/context";
import { ThreadScreen } from "@/components/family/screens/MessagesScreens";

/* /p/messages/[thread]: one conversation (shared with /s: src/components/family/screens/MessagesScreens.tsx). */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/p/messages/[thread]">): Promise<Metadata> {
  const { thread } = await params;
  return familyMeta("Message", `/p/messages/${thread}`);
}

export default async function ThreadPage({ params, searchParams }: PageProps<"/p/messages/[thread]">) {
  return <ThreadScreen area="p" thread={(await params).thread} sent={(await searchParams).sent === "1"} />;
}

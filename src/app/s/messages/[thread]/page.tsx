import type { Metadata } from "next";
import { learnerMeta } from "@/components/family/context";
import { ThreadScreen } from "@/components/family/screens/MessagesScreens";

/* /s/messages/[thread]: the adult learner's own (the screen is shared with /p). */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/s/messages/[thread]">): Promise<Metadata> {
  const { thread } = await params;
  return learnerMeta("Message", `/s/messages/${thread}`);
}

export default async function ThreadPage({ params, searchParams }: PageProps<"/s/messages/[thread]">) {
  return <ThreadScreen area="s" thread={(await params).thread} sent={(await searchParams).sent === "1"} />;
}

import { familyMeta } from "@/components/family/context";
import { NewMessageScreen } from "@/components/family/screens/MessagesScreens";

/* /p/messages/new: opened from a child's page it starts filled in (shared with /s: src/components/family/screens/MessagesScreens.tsx). */

export const instant = false;
export const metadata = familyMeta("New message", "/p/messages/new");

export default async function NewMessagePage({ searchParams }: PageProps<"/p/messages/new">) {
  return <NewMessageScreen area="p" sp={await searchParams} />;
}

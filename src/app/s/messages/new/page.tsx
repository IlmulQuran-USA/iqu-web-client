import { learnerMeta } from "@/components/family/context";
import { NewMessageScreen } from "@/components/family/screens/MessagesScreens";

/* /s/messages/new: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("New message", "/s/messages/new");

export default async function NewMessagePage({ searchParams }: PageProps<"/s/messages/new">) {
  return <NewMessageScreen area="s" sp={await searchParams} />;
}

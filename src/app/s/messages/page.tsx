import { learnerMeta } from "@/components/family/context";
import { MessagesScreen } from "@/components/family/screens/MessagesScreens";

/* /s/messages: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Messages", "/s/messages", "Your messages with the Ilm-Ul-Quran USA team.");

export default function MessagesPage() {
  return <MessagesScreen area="s" />;
}

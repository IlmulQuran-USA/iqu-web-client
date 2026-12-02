import { familyMeta } from "@/components/family/context";
import { MessagesScreen } from "@/components/family/screens/MessagesScreens";

/* /p/messages (shared with /s/messages: src/components/family/screens/MessagesScreens.tsx). */

export const instant = false;
export const metadata = familyMeta("Messages", "/p/messages", "Your messages with the Ilm-Ul-Quran USA team.");

export default function MessagesPage() {
  return <MessagesScreen area="p" />;
}

import { familyMeta } from "@/components/family/context";
import { NotificationsScreen } from "@/components/family/screens/NotificationsScreen";

/* /p/notifications (shared with /s: src/components/family/screens/NotificationsScreen.tsx). */

export const instant = false;
export const metadata = familyMeta("Notifications", "/p/notifications");

export default function NotificationsPage() {
  return <NotificationsScreen area="p" />;
}

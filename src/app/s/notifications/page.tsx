import { learnerMeta } from "@/components/family/context";
import { NotificationsScreen } from "@/components/family/screens/NotificationsScreen";

/* /s/notifications: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Notifications", "/s/notifications");

export default function NotificationsPage() {
  return <NotificationsScreen area="s" />;
}

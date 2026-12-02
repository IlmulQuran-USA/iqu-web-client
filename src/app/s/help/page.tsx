import { learnerMeta } from "@/components/family/context";
import { HelpScreen } from "@/components/family/screens/HelpScreen";

/* /s/help: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Help", "/s/help");

export default function HelpPage() {
  return <HelpScreen area="s" />;
}

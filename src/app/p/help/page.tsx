import { familyMeta } from "@/components/family/context";
import { HelpScreen } from "@/components/family/screens/HelpScreen";

/* /p/help (shared with /s: src/components/family/screens/HelpScreen.tsx). */

export const instant = false;
export const metadata = familyMeta("Help", "/p/help");

export default function HelpPage() {
  return <HelpScreen area="p" />;
}

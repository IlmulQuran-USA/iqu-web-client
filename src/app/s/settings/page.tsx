import { learnerMeta } from "@/components/family/context";
import { SettingsScreen } from "@/components/family/screens/SettingsScreen";

/* /s/settings: the adult learner's own (the screen is shared with /p). */

export const instant = false;
export const metadata = learnerMeta("Settings", "/s/settings");

export default async function SettingsPage({ searchParams }: PageProps<"/s/settings">) {
  return <SettingsScreen area="s" password={(await searchParams).password === "reset"} />;
}

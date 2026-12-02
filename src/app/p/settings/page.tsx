import { familyMeta } from "@/components/family/context";
import { SettingsScreen } from "@/components/family/screens/SettingsScreen";

/* /p/settings (shared with /s: src/components/family/screens/SettingsScreen.tsx). */

export const instant = false;
export const metadata = familyMeta("Settings", "/p/settings");

export default async function SettingsPage({ searchParams }: PageProps<"/p/settings">) {
  return <SettingsScreen area="p" password={(await searchParams).password === "reset"} />;
}

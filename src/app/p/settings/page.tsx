import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { SettingsForm } from "@/components/family/SettingsForm";
import { MoreLink, PageHead, Section } from "@/components/family/ui";
import { ZONE_LABELS } from "@/lib/family/ops";

/*
 * /p/settings: the guardian's profile (plan §4.3): name, phone, email (read
 * only: it is the sign-in), time zone, and the notification matrix. The
 * password is managed by the sign-in service (Clerk, when it is connected):
 * "Send me a reset link" says it is being set up once pressed (rule 5).
 */

export const instant = false;
export const metadata = familyMeta("Settings", "/p/settings");

export default async function SettingsPage({ searchParams }: PageProps<"/p/settings">) {
  const asked = (await searchParams).password === "reset";
  const ctx = await familyContext("/p/settings");
  const { view, viewer } = ctx;
  const zones: { value: string; label: string }[] = Object.entries(ZONE_LABELS).map(([value, label]) => ({ value, label }));
  if (!zones.some((z) => z.value === view.profile.zone)) zones.unshift({ value: view.profile.zone, label: view.profile.zone.replace(/_/g, " ") });

  return (
    <FamilyShell ctx={ctx} title="Settings" current="/p/settings">
      <div className="max-w-form space-y-8">
        <PageHead title="Settings" lead="Your details, the time zone your portal uses, and how we let you know about things." />
        <SettingsForm profile={view.profile} email={viewer.email} zones={zones} />
        <Section title="Password" id="password" tone="quiet">
          {asked ? (
            <p role="status" className="text-ui text-ink-body">
              Password emails are being set up. Nothing has been sent, and your password is unchanged.
            </p>
          ) : (
            <>
              <p className="text-ui text-ink-body">We email you a link to choose a new password.</p>
              <MoreLink href="/p/settings?password=reset#password">Send me a reset link</MoreLink>
            </>
          )}
        </Section>
      </div>
    </FamilyShell>
  );
}

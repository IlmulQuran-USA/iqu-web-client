import { FamilyShell, portalContext, type PortalArea } from "@/components/family/context";
import { SettingsForm } from "@/components/family/SettingsForm";
import { Fact, MoreLink, PageHead, Section } from "@/components/family/ui";
import { ZONE_LABELS } from "@/lib/family/ops";

/*
 * The profile, for the guardian (/p/settings) and the adult learner
 * (/s/settings) (plan §4.2, §4.3): name, phone, email (read only: it is the
 * sign-in), time zone, and the notification matrix (email and in the portal;
 * WhatsApp only ever from our team in person). The password is managed by
 * the sign-in service (Clerk, when it is connected): "Send me a reset link"
 * says it is being set up once pressed (rule 5). The learner also sees the
 * portal's language: English only in v1 (plan Q5, open).
 */

export async function SettingsScreen({ area, password }: { area: PortalArea; password: boolean }) {
  const ctx = await portalContext(area, `/${area}/settings`);
  const asked = password;
  const { view, viewer } = ctx;
  const zones: { value: string; label: string }[] = Object.entries(ZONE_LABELS).map(([value, label]) => ({ value, label }));
  if (!zones.some((z) => z.value === view.profile.zone)) zones.unshift({ value: view.profile.zone, label: view.profile.zone.replace(/_/g, " ") });

  return (
    <FamilyShell ctx={ctx} title="Settings" current={`${ctx.base}/settings`}>
      <div className="max-w-form space-y-8">
        <PageHead title="Settings" lead="Your details, the time zone your portal uses, and how we let you know about things." />
        <SettingsForm profile={view.profile} email={viewer.email} zones={zones} area={ctx.area} />
        {ctx.area === "s" ? (
          <Section title="Language" id="language" tone="quiet">
            <dl>
              <Fact label="The portal’s language">English</Fact>
            </dl>
            <p className="mt-2 text-ui text-ink-muted">The portal is in English for now. It is the only language to choose from.</p>
          </Section>
        ) : null}
        <Section title="Password" id="password" tone="quiet">
          {asked ? (
            <p role="status" className="text-ui text-ink-body">
              Password emails are being set up. Nothing has been sent, and your password is unchanged.
            </p>
          ) : (
            <>
              <p className="text-ui text-ink-body">We email you a link to choose a new password.</p>
              <MoreLink href={`${ctx.base}/settings?password=reset#password`}>Send me a reset link</MoreLink>
            </>
          )}
        </Section>
      </div>
    </FamilyShell>
  );
}

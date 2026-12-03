import { Fact, MoreLink, PageHead, Section } from "@/components/family/ui";
import { zoneLabelIn } from "@/components/portal/format";
import { teacherContext, teacherMeta, TeacherShell } from "@/components/teacher/context";
import { courseLabel } from "@/components/teacher/ui";

/*
 * /t/settings (W-TCH-00.2; plan §4.4, as reduced by owner answer 6; parity audit, 3 Dec 2026). The teacher's own
 * account: name as our team writes it, sign-in email, the time zone the portal uses (Dhaka), the courses they
 * teach, and a password reset link. Name, phone and photo are kept by the admin team, so they are facts here, not
 * fields. Notifications: the Telegram bots send every class reminder and report, and the portal sends none of its
 * own (owner answer 6), so there is nothing to choose. Short sentences: teachers have limited English.
 */

export const instant = false;

export const metadata = teacherMeta("Settings", "/t/settings", "Your teacher account at Ilm-Ul-Quran USA.");

export default async function TeacherSettingsPage({ searchParams }: PageProps<"/t/settings">) {
  const ctx = await teacherContext("/t/settings");
  const asked = (await searchParams).password === "reset";
  const now = new Date();
  const view = await ctx.data.teaching.view(ctx.teacherId, now, now);
  if (!view) return null;
  const { teacher } = view;

  return (
    <TeacherShell ctx={ctx} title="Settings" current="/t/settings">
      <div className="max-w-form space-y-8">
        <PageHead title="Settings" lead="Your account, and where your notices come from." />

        <Section title="Your account" id="account">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label="Name">{teacher.name}</Fact>
            <Fact label="Sign-in email">
              <span className="[overflow-wrap:anywhere]">{ctx.viewer.email}</span>
            </Fact>
            <Fact label="Time zone">{zoneLabelIn(teacher.zone, now)}</Fact>
            <Fact label="Courses">{teacher.courses.length ? teacher.courses.map((c) => courseLabel(c)).join(", ") : "None yet"}</Fact>
          </dl>
          <p className="mt-4 text-ui text-ink-muted">Our admin team keeps your name, phone and photo. To change them, please ask the admin team.</p>
        </Section>

        <Section title="Notifications" id="notifications" tone="quiet">
          <p className="text-ui text-ink-body">Class reminders, cutoff reminders and reports come from the Telegram bots, as now. The portal does not send its own notices, so there is nothing to choose here.</p>
        </Section>

        <Section title="Password" id="password" tone="quiet">
          {asked ? (
            <p role="status" className="text-ui text-ink-body">
              Password emails are being set up. Nothing has been sent, and your password is unchanged.
            </p>
          ) : (
            <>
              <p className="text-ui text-ink-body">We email you a link to choose a new password.</p>
              <MoreLink href="/t/settings?password=reset#password">Send me a reset link</MoreLink>
            </>
          )}
        </Section>
      </div>
    </TeacherShell>
  );
}

import { Mail, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import { site } from "@/content/site";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { MoreLink, PageHead, Section } from "@/components/family/ui";
import { ButtonLink } from "@/components/ui/Button";

/*
 * /p/help (plan §4.3, sidebar): how to reach our team, from site.ts (never an
 * invented number or promised reply time), and where to go for the things
 * families ask about most. Messages sent here reach the admin's inbox.
 */

export const instant = false;
export const metadata = familyMeta("Help", "/p/help");

const TOPICS: { q: string; a: string; href: string; link: string }[] = [
  {
    q: "A class was missed, or the teacher didn’t come",
    a: "Tell us from the class on your child’s page (Report a problem). A class the teacher missed is never counted against your child, and we arrange a make-up.",
    href: "/p/overview",
    link: "Your children",
  },
  { q: "Changing days, times or the course", a: "Message our team with what would suit you. We check the teacher’s timetable and confirm with you before anything changes.", href: "/p/messages/new", link: "Message our team" },
  { q: "A payment didn’t go through", a: "Classes continue while we sort it out together. You can pay or change your card from Billing, or talk to us.", href: "/p/billing", link: "Billing" },
  { q: "Help with the fee", a: "You can ask for help with the fee at any time, in confidence. It never affects your child’s place.", href: "/p/messages/new?topic=billing", link: "Ask about fees" },
];

function Channel({ href, icon: Icon, label, value }: { href: string; icon: LucideIcon; label: string; value: string }) {
  return (
    <a href={href} className="flex min-h-16 min-w-0 items-center gap-3 rounded-card border border-rule p-4 transition-colors duration-(--duration-micro) ease-riwaq hov:border-ink">
      <Icon aria-hidden="true" strokeWidth={1.5} className="size-6 shrink-0 text-accent-strong" />
      <span className="min-w-0">
        <span className="block font-medium text-ink">{label}</span>
        <span className="block text-ui [overflow-wrap:anywhere] text-ink-body tabular-nums">{value}</span>
      </span>
    </a>
  );
}

export default async function HelpPage() {
  const ctx = await familyContext("/p/help");
  return (
    <FamilyShell ctx={ctx} title="Help" current="/p/help">
      <div className="space-y-8">
        <PageHead title="Help" lead="We read every message. Write to us here and the reply comes back to Messages and to your email; for anything urgent, call or WhatsApp us." />
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/p/messages/new" variant="primary">
            Message our team
          </ButtonLink>
        </div>
        <ul className="grid gap-3 md:grid-cols-3" aria-label="Other ways to reach us">
          {site.whatsapp ? (
            <li className="min-w-0">
              <Channel href={site.whatsapp.href} icon={MessageCircle} label="WhatsApp" value={site.whatsapp.display} />
            </li>
          ) : null}
          {site.phone ? (
            <li className="min-w-0">
              <Channel href={site.phone.href} icon={Phone} label="Call or text" value={site.phone.display} />
            </li>
          ) : null}
          {site.email ? (
            <li className="min-w-0">
              <Channel href={`mailto:${site.email}`} icon={Mail} label="Email" value={site.email} />
            </li>
          ) : null}
        </ul>
        <Section title="Common questions" id="topics">
          <dl className="divide-y divide-rule">
            {TOPICS.map((t) => (
              <div key={t.q} className="py-3 first:pt-0 last:pb-0">
                <dt className="font-medium text-ink">{t.q}</dt>
                <dd className="mt-1 max-w-measure text-ui text-ink-body">
                  <p>{t.a}</p>
                  <MoreLink href={t.href}>{t.link}</MoreLink>
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-x-6 border-t border-rule pt-2">
            <MoreLink href="/faq">All questions and answers</MoreLink>
            <MoreLink href="/legal/refund">Tuition and refunds policy</MoreLink>
            <MoreLink href="/contact">Contact page</MoreLink>
          </div>
        </Section>
      </div>
    </FamilyShell>
  );
}

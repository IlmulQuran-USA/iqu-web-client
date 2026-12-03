import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { ConfirmWeekForm } from "@/components/family/ConfirmWeekForm";
import { familyContext, familyMeta, FamilyShell } from "@/components/family/context";
import { Saved } from "@/components/family/fields";
import { MoreLink } from "@/components/family/ui";
import { AttendanceStatusBadge } from "@/components/portal/AttendanceStatusBadge";
import { AuthLayout, PreviewLabel } from "@/components/portal/AuthLayout";
import { shortDayIn, timeWithZone } from "@/components/portal/format";
import { ButtonLink } from "@/components/ui/Button";
import { getData } from "@/data";
import type { WeekConfirmation } from "@/data/contracts/family";
import { getViewer } from "@/lib/auth/viewer";
import { dayText } from "@/lib/family/billing";
import { linkSecret, verifyLink } from "@/lib/family/signed-link";
import { portalAuth, portalEnabled } from "@/lib/site-env";

/*
 * /p/confirm/[week] (spec §7D.4 weekly confirmation; plan §4.3): "Were this
 * week's classes right?" Opened from the Friday email's signed link without
 * signing in (?t=, 14 days, src/lib/family/signed-link.ts), or by a
 * signed-in parent from Notifications. The family always comes from the
 * signed link or the session, never from the URL. It shows that week only:
 * classes held of scheduled and the class length, never Zoom minutes (owner
 * answer 8). States: the question, already answered, link expired or not
 * valid, week not found, sign in needed.
 */

export const instant = false;

export async function generateMetadata({ params }: PageProps<"/p/confirm/[week]">): Promise<Metadata> {
  const { week } = await params;
  return familyMeta("This week’s classes", `/p/confirm/${week}`);
}

const WEEK = /^\d{4}-W\d{2}$/;

function Summary({ c }: { c: WeekConfirmation }) {
  return (
    <div className="rounded-card border border-rule p-5">
      <p className="text-ui text-ink-muted">
        {dayText(c.from)} to {dayText(c.to)}
      </p>
      <ul className="mt-3 divide-y divide-rule">
        {c.classes.map((k) => (
          <li key={k.studentId} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="font-medium text-ink">{k.firstName}</span>
              <span className="text-ui text-ink-body tabular-nums">
                {k.held} of {k.scheduled} {k.scheduled === 1 ? "class" : "classes"} attended · {k.classLength} min each
              </span>
            </div>
            {/* Each class, its day and time in the family's zone, and its status (W-PAR-03.2). */}
            <ul aria-label={`${k.firstName}’s classes this week`} className="mt-2 space-y-1.5">
              {k.sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-ui text-ink-body">
                  <span className="tabular-nums">
                    {shortDayIn(new Date(s.startsAt), c.zone)}, {timeWithZone(new Date(s.startsAt), c.zone)}
                  </span>
                  {s.status ? <AttendanceStatusBadge status={s.status} /> : <span className="text-ink-muted">Being checked</span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Body({ week, c, token, state }: { week: string; c: WeekConfirmation | null; token: string | null; state: "ask" | "invalid" | "expired" | "signin" | "missing" }) {
  const next = `/login?next=${encodeURIComponent(`/p/confirm/${week}`)}`;
  if (state === "invalid" || state === "expired")
    return (
      <Block title={state === "expired" ? "This link has expired" : "This link doesn’t work"}>
        <p>{state === "expired" ? "Links to check a week last 14 days." : "It may have been copied only in part."} Sign in to see your classes, or message our team if something was wrong.</p>
        <Actions next={next} />
      </Block>
    );
  if (state === "signin")
    return (
      <Block title="Please sign in">
        <p>Sign in to tell us whether this week’s classes were right.</p>
        <Actions next={next} />
      </Block>
    );
  if (state === "missing" || !c)
    return (
      <Block title="We couldn’t find this week">
        <p>There is nothing to check for this week. If something about your classes was wrong, please message our team.</p>
        <Actions next={next} />
      </Block>
    );
  if (c.answer)
    return (
      <Block title="Thank you, we have your answer">
        <Summary c={c} />
        <Saved>
          {c.answer.ok ? "You confirmed this week’s classes were right." : "You told us something was wrong. Our team is looking into it."}
          {c.answer.comment ? <span className="mt-1 block text-ink-body">“{c.answer.comment}”</span> : null}
        </Saved>
        <ButtonLink href={token ? "/login?next=%2Fp%2Foverview" : "/p/overview"} variant="secondary">
          {token ? "Sign in to your family’s page" : "Back to your overview"}
        </ButtonLink>
      </Block>
    );
  return (
    <Block title={`Were the classes in the week of ${dayText(c.from)} right?`}>
      <p>Here is what our records show. If anything is wrong, tell us and our team will check it.</p>
      <Summary c={c} />
      <ConfirmWeekForm week={week} token={token} />
    </Block>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-5">
      <h1 className="font-display text-heading-xl font-medium text-balance text-ink md:text-display-md">{title}</h1>
      <div className="space-y-5 text-body text-ink-body">{children}</div>
    </div>
  );
}

function Actions({ next }: { next: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <ButtonLink href={next} variant="secondary">
        Sign in
      </ButtonLink>
      <MoreLink href="/contact">Contact our team</MoreLink>
    </div>
  );
}

export default async function ConfirmWeekPage({ params, searchParams }: PageProps<"/p/confirm/[week]">) {
  await connection();
  if (!portalEnabled()) notFound();
  const { week } = await params;
  if (!WEEK.test(week)) notFound();
  const raw = (await searchParams).t;
  const token = (Array.isArray(raw) ? raw[0] : raw) || null;

  // A signed-in parent without a link: inside their own portal.
  if (!token) {
    const viewer = await getViewer();
    if (viewer?.roles.includes("parent")) {
      const ctx = await familyContext(`/p/confirm/${week}`);
      const c = ctx.view.confirmations.find((x) => x.week === week) ?? null;
      return (
        <FamilyShell ctx={ctx} title="This week’s classes" current="/p/notifications">
          <div className="max-w-form">
            <Body week={week} c={c} token={null} state={c ? "ask" : "missing"} />
          </div>
        </FamilyShell>
      );
    }
  }

  let state: "ask" | "invalid" | "expired" | "signin" | "missing" = "signin";
  let c: WeekConfirmation | null = null;
  const secret = linkSecret();
  if (token) {
    const check = secret ? await verifyLink(token, "week-confirm", secret, undefined, week) : ({ ok: false, reason: "invalid" } as const);
    if (!check.ok) state = check.reason;
    else {
      c = await getData().family.confirmation(check.claims.f, week);
      state = c ? "ask" : "missing";
    }
  }

  return (
    <AuthLayout tag={portalAuth() === "preview" ? <PreviewLabel /> : undefined}>
      <Body week={week} c={c} token={token} state={state} />
    </AuthLayout>
  );
}

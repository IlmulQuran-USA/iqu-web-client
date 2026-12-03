import { ArrowRight, CircleAlert, HeartHandshake, Info, Lock, Paperclip, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AttendanceStatusBadge } from "@/components/portal/AttendanceStatusBadge";
import { shortDayIn, timeWithZone } from "@/components/portal/format";
import { ButtonLink } from "@/components/ui/Button";
import type { Attachment, FamilySession } from "@/data/contracts/family";
import type { Fund } from "@/data/contracts/billing";
import { attachmentLabel } from "@/lib/family/attachments";
import { fundLabel, type BillingNotice } from "@/lib/family/billing";
import { cn } from "@/lib/cn";

/*
 * The family portal's building blocks (portal Batch 3). Server components
 * only: no client code ships for any of them. Operate surface (impeccable):
 * familiar patterns, one filled button per view, soft status badges, the
 * family's own time zone on every time, and plain, warm words.
 */

export function PageHead({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="font-display text-heading-xl font-medium text-balance text-ink md:text-display-md">{title}</h1>
        {lead ? <div className="mt-2 max-w-measure text-body text-ink-body">{lead}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </div>
  );
}

export function Section({ title, id, actions, children, className, tone = "plain" }: { title: string; id?: string; actions?: ReactNode; children: ReactNode; className?: string; tone?: "plain" | "quiet" }) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section aria-labelledby={headingId} id={id} className={cn("rounded-card p-5 sm:p-6", tone === "plain" ? "border border-rule bg-paper" : "bg-surface-2", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="font-display text-heading-md font-medium text-ink">
          {title}
        </h2>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** An in-sentence or after-section link: underlined, 44 px tall. */
export function MoreLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex min-h-11 items-center gap-1 text-ui font-medium text-link underline decoration-1 underline-offset-2 hov:decoration-2", className)}>
      {children}
      <ArrowRight aria-hidden="true" strokeWidth={1.5} className="size-4 shrink-0" />
    </Link>
  );
}

/** "All children · Yusuf · Maryam" (plan §4.3: the child switcher). Links, so it works without JavaScript. */
export function ChildSwitcher({ items, current }: { items: { id: string; firstName: string }[]; current: string | "all" }) {
  if (items.length < 2) return null;
  const all = [{ id: "all", label: "All children", href: "/p/overview" }, ...items.map((c) => ({ id: c.id, label: c.firstName, href: `/p/children/${c.id}` }))];
  return (
    <nav aria-label="Choose a child" className="-mx-1 -my-1 overflow-x-auto">
      <ul className="flex min-w-max gap-2 p-1">
        {all.map((item) => {
          const active = item.id === current;
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-pill border px-4 text-ui font-medium transition-colors duration-(--duration-micro) ease-riwaq",
                  active ? "border-ink bg-tint text-ink" : "border-rule text-ink-body hov:border-ink hov:text-ink",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** "Mon 30 Nov · 4:15 PM CT · 40 min" with the status (never the Zoom minutes: owner answer 8). */
export function ClassRow({ s, zone, label, action }: { s: FamilySession; zone: string; label?: string; action?: ReactNode }) {
  const at = new Date(s.startsAt);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3">
      <span className="min-w-0 text-ui">
        {label ? <span className="font-medium text-ink">{label} · </span> : null}
        <span className="text-ink">{shortDayIn(at, zone)}</span>
        <span className="text-ink-body tabular-nums">
          {" "}
          · {timeWithZone(at, zone)} · {s.minutes} min
        </span>
        {s.kind === "makeup" ? <span className="text-ink-body"> · make-up class</span> : null}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        {s.status ? (
          <AttendanceStatusBadge status={s.status} />
        ) : s.state === "in_progress" ? (
          <span className="inline-flex items-center rounded-chip bg-info-tint px-2 py-0.5 text-ui-sm font-medium text-info">In class now</span>
        ) : (
          <span className="text-ui-sm text-ink-muted">{s.state === "ended" ? "Being checked" : "Upcoming"}</span>
        )}
        {action}
      </span>
    </li>
  );
}

const JOIN_PREVIEW: { key: string; label: string }[] = [
  { key: "", label: "As it is now" },
  { key: "disabled", label: "Before Join opens" },
  { key: "armed", label: "10 minutes before" },
  { key: "live", label: "In progress" },
  { key: "ended", label: "After the class" },
];

/** Preview only (mock data): see the Join button in each of its states, like the billing states switch. */
export function JoinPreviewSwitch({ path, current, who }: { path: string; current: string | null; who: "Students" | "Families" | "Teachers" }) {
  return (
    <nav aria-label="Preview the Join button" className="space-y-2 print:hidden">
      <PreviewNote>Preview only: see the next class’s Join button as it looks at other times. {who} never see this.</PreviewNote>
      <ul className="flex flex-wrap gap-2">
        {JOIN_PREVIEW.map(({ key, label }) => (
          <li key={key || "now"}>
            <Link
              href={key ? `${path}?join=${key}` : path}
              aria-current={(current ?? "") === key ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-pill border px-4 text-ui font-medium", (current ?? "") === key ? "border-ink bg-tint text-ink" : "border-rule text-ink-body hov:border-ink")}
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A fully funded child: a card, never a $0 line (spec §7D.3, PRODUCT principle 3). */
export function ScholarshipCard({ name, course, fund, compact = false, self = false }: { name: string; course: string; fund: Fund | null; compact?: boolean; self?: boolean }) {
  const whose = self ? "Your" : `${name}’s`;
  return (
    <div className="flex gap-3 rounded-card bg-tint p-4 sm:p-5">
      <HeartHandshake aria-hidden="true" strokeWidth={1.5} className="mt-0.5 size-6 shrink-0 text-accent-strong" />
      <div className="min-w-0">
        <p className="font-medium text-ink">
          {whose} {fund === "zakat" ? "Zakat scholarship" : "scholarship"}
        </p>
        <p className="mt-1 text-ui text-ink-body">
          {whose} {course} classes are fully funded by {fundLabel(fund)}. There is nothing to pay
          {compact ? "." : self ? ", and nothing about this changes your place or your classes." : ", and nothing about this changes your child’s place or classes."}
        </p>
        {compact ? null : <p className="mt-2 text-ui text-ink-muted">Generous donors make this possible. If your situation changes, just let us know.</p>}
        {/* W-STU-08.2a: a Zakat scholarship links to how the fund works (parity audit, 3 Dec 2026). */}
        {!compact && fund === "zakat" ? (
          <Link
            href="/donate#zakat"
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-ui font-medium text-link underline decoration-1 underline-offset-2 hov:decoration-2"
          >
            How the Zakat fund works
            <ArrowRight aria-hidden="true" strokeWidth={1.5} className="size-4" />
          </Link>
        ) : null}
      </div>
    </div>
  );
}

const NOTICE_TONE: Record<BillingNotice["tone"], { box: string; icon: LucideIcon; color: string }> = {
  info: { box: "bg-info-tint", icon: Info, color: "text-info" },
  warning: { box: "bg-warning-tint", icon: TriangleAlert, color: "text-warning" },
  danger: { box: "bg-danger-tint", icon: CircleAlert, color: "text-danger" },
};

/** The billing state in plain words and what to do next. The page's one filled button is the first action, when there is one. */
export function BillingNoticeBox({ notice, headingLevel = 2 }: { notice: BillingNotice; headingLevel?: 2 | 3 }) {
  const t = NOTICE_TONE[notice.tone];
  const Icon = t.icon;
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <div role={notice.tone === "danger" ? "alert" : undefined} className={cn("rounded-card p-5", t.box)}>
      <H className="flex items-start gap-2 font-sans text-body font-medium text-ink">
        <Icon aria-hidden="true" strokeWidth={1.5} className={cn("mt-0.5 size-5 shrink-0", t.color)} />
        {notice.title}
      </H>
      <div className="mt-2 space-y-2 pl-7 text-ui text-ink-body">
        {notice.body.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      {notice.actions.length ? (
        <div className="mt-4 flex flex-wrap gap-3 pl-7">
          {notice.actions.map((a) => (
            <ButtonLink key={a.href} href={a.href} variant={a.primary ? "primary" : "secondary"}>
              {a.label}
            </ButtonLink>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A designed empty state: one sentence and, when there is one, one way forward. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card bg-surface-2 px-5 py-8 text-center">
      <p className="mx-auto max-w-measure text-body text-ink-body">{children}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

/** A labelled fact (read only). */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-ui text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-body text-ink">{children}</dd>
    </div>
  );
}

/**
 * A system fact (spec §7C.3 ReadOnlyFact): surface-2, no border, no focus
 * ring, a small system glyph; never a disabled input. For a <dl>.
 */
export function ReadOnlyFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-card bg-surface-2 px-4 py-3">
      <dt className="flex items-center gap-1.5 text-ui text-ink-muted">
        <Lock aria-hidden="true" strokeWidth={1.5} className="size-3.5 shrink-0" />
        {label}
      </dt>
      <dd className="mt-1 text-body text-ink">{children}</dd>
    </div>
  );
}

/** An attached file: its name, kind and size. On the preview the file itself was never uploaded, and the line says so. */
export function AttachmentLine({ file, preview }: { file: Attachment | null | undefined; preview: boolean }) {
  if (!file) return null;
  return (
    <p className="mt-2 flex items-start gap-1.5 text-ui break-words text-ink-body">
      <Paperclip aria-hidden="true" strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-ink-muted" />
      <span>
        <span className="sr-only">Attachment: </span>
        {attachmentLabel(file)}
        {preview ? <span className="text-ink-muted"> · preview: the file itself was not uploaded</span> : null}
      </span>
    </p>
  );
}

/** A preview-only note (owner answer 2): never shown on a live account. */
export function PreviewNote({ children, plain = false }: { children: ReactNode; plain?: boolean }) {
  // Printed too: a sample receipt or report on paper must still say it is a sample.
  // Inside a card (plain) it is a quiet line, not a box within the box.
  if (plain) return <p className="text-ui-sm text-ink-muted">{children}</p>;
  return <p className="rounded-card border border-dashed border-field-border px-4 py-3 text-ui text-ink-body">{children}</p>;
}

/**
 * Reached a step that needs a service not connected yet (Stripe): said here,
 * only once the family reaches it (owner rule 5), never as a disabled button
 * earlier in the flow. Nothing is sent or charged.
 */
export function BeingSetUp({ title, children, back }: { title: string; children?: ReactNode; back: { href: string; label: string } }) {
  return (
    <div role="status" className="rounded-card border border-rule p-6 sm:p-8">
      <h2 className="font-display text-heading-lg font-medium text-ink">{title}</h2>
      <p className="mt-2 max-w-measure text-body text-ink-body">This step is being set up. Nothing has been sent or charged{children ? "" : ", and nothing about your account has changed"}.</p>
      {children ? <div className="mt-2 max-w-measure text-body text-ink-body">{children}</div> : null}
      <ButtonLink href={back.href} variant="secondary" className="mt-6">
        {back.label}
      </ButtonLink>
    </div>
  );
}

/** "Step 1 of 2" for a short flow. */
export function StepCount({ step, of }: { step: number; of: number }) {
  return (
    <p className="text-ui text-ink-muted">
      Step {step} of {of}
    </p>
  );
}

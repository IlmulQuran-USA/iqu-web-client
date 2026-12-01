import { cn } from "@/lib/cn";

/*
 * Status chips (spec §6.3; DESIGN.md §2 Status): always a soft badge, tint +
 * strong text, never a solid fill; the word carries the meaning, never the
 * colour alone. No green except a success state.
 */

type Tone = "success" | "warning" | "danger" | "info" | "neutral";

const TONES: Record<Tone, string> = {
  success: "bg-success-tint text-success",
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  info: "bg-info-tint text-info",
  neutral: "bg-surface text-ink-body",
};

/** The tone of a status word across the admin (registrations, billing, coupons, donations, payments, flags). */
const TONE_OF: Record<string, Tone> = {
  enrolled: "success",
  paid: "success",
  confirmed: "success",
  active: "success",
  succeeded: "success",
  resolved: "success",
  pending: "info",
  card_pending: "info",
  link_sent: "info",
  free_month: "info",
  waiting_first_charge: "info",
  contacted: "info",
  new: "info",
  in_transit: "info",
  pending_review: "warning",
  review: "warning",
  needs_course: "warning",
  not_set_up: "warning",
  bank_verification: "warning",
  partial: "warning",
  paused: "warning",
  ending: "warning",
  used_up: "warning",
  past_due: "danger",
  unpaid: "danger",
  problem: "danger",
  failed: "danger",
  disputed: "danger",
  refunded: "neutral",
  cancelled: "neutral",
  canceled: "neutral",
  expired: "neutral",
  disabled: "neutral",
  closed: "neutral",
  not_billed: "neutral",
  not_sent: "neutral",
  archived: "neutral",
};

export function StatusChip({ status, label, tone, className }: { status: string; label?: string; tone?: Tone; className?: string }) {
  const t = tone ?? TONE_OF[status] ?? "neutral";
  return (
    <span className={cn("inline-flex min-h-6 items-center rounded-chip px-2 text-ui-xs font-medium whitespace-nowrap", TONES[t], className)}>
      {label ?? status.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase())}
    </span>
  );
}

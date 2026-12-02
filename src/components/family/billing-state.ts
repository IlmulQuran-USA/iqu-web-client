import type { FamilyContext } from "@/components/family/context";
import { familyBilling, PREVIEW_STATES, previewAccount, type FamilyBilling, type PreviewState } from "@/lib/family/billing";
import { ymdIn } from "@/lib/family/view";

/*
 * The family's (or the adult learner's) billing for the billing pages. On
 * the preview only (mock data), ?state= shows the same page in another
 * billing state for the owner's review (payment failed, unpaid months, free
 * month, everyone funded); a live account always shows its own state.
 */
export function billingFor(ctx: FamilyContext, raw: string | string[] | undefined): { bill: FamilyBilling | null; state: PreviewState | null; today: string; q: string } {
  const today = ymdIn(ctx.zone, new Date(ctx.view.now));
  const asked = (Array.isArray(raw) ? raw[0] : raw) ?? "";
  const state = ctx.preview && (PREVIEW_STATES as readonly string[]).includes(asked) ? (asked as PreviewState) : null;
  const account = ctx.view.billing ? (state ? previewAccount(ctx.view.billing, state, today) : ctx.view.billing) : null;
  return { bill: account ? familyBilling(account, ctx.view.children, today, { base: ctx.base, self: ctx.area === "s" }) : null, state, today, q: state ? `?state=${state}` : "" };
}

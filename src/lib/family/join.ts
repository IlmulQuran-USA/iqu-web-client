/*
 * When "Join class" works (spec §7D.3 JoinClassButton; plan §4.2, §4.3).
 * Pure, so the button, the server action that hands out the meeting link and
 * the tests share one rule:
 *
 *   disabled  more than 10 minutes before the start: the button is ghost,
 *             with the time it opens beside it
 *   armed     10 minutes before → the start: "Join class"
 *   live      the start → 30 minutes after the end: "Join now — in progress"
 *             (a class can run late, and someone who dropped out can rejoin)
 *   ended     30 minutes after the end: the button gives way to the summary
 *
 * The meeting link is only ever given out while the class is armed or live.
 */

export const JOIN_OPENS_BEFORE_MIN = 10;
export const JOIN_CLOSES_AFTER_END_MIN = 30;

export type JoinState = "disabled" | "armed" | "live" | "ended";
export const JOIN_STATES: readonly JoinState[] = ["disabled", "armed", "live", "ended"];

const MIN = 60_000;

export function joinOpensAt(startsAt: string): Date {
  return new Date(new Date(startsAt).getTime() - JOIN_OPENS_BEFORE_MIN * MIN);
}

export function joinState(startsAt: string, minutes: number, nowMs: number): JoinState {
  const start = new Date(startsAt).getTime();
  if (nowMs < start - JOIN_OPENS_BEFORE_MIN * MIN) return "disabled";
  if (nowMs < start) return "armed";
  if (nowMs < start + (minutes + JOIN_CLOSES_AFTER_END_MIN) * MIN) return "live";
  return "ended";
}

/** The link can be handed out now. */
export const canJoin = (state: JoinState) => state === "armed" || state === "live";

export type JoinDecision = { ok: true } | { ok: false; reason: "not-yours" | "too-early" | "ended"; opensAt?: Date };

/**
 * May this person have the meeting link for this class now? `own` is the
 * person's own classes only (a parent's children's, or the adult learner's
 * own), so a class id from anyone else is "not-yours". `forced` is the
 * preview's ?join= state (mock data only; never on live data).
 */
export function decideJoin(own: { id: string; startsAt: string; minutes: number }[], sessionId: string, nowMs: number, forced: JoinState | null = null): JoinDecision {
  const s = own.find((x) => x.id === sessionId);
  if (!s) return { ok: false, reason: "not-yours" };
  const state = forced ?? joinState(s.startsAt, s.minutes, nowMs);
  if (state === "disabled") return { ok: false, reason: "too-early", opensAt: joinOpensAt(s.startsAt) };
  if (state === "ended") return { ok: false, reason: "ended" };
  return { ok: true };
}

/** The preview's ?join= switch (mock data only): the next class shown in another state for review. */
export function previewJoinState(raw: string | string[] | undefined, preview: boolean): JoinState | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return preview && v && (JOIN_STATES as readonly string[]).includes(v) ? (v as JoinState) : null;
}

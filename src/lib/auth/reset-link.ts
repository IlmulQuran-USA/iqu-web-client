import type { LinkCheck } from "../family/signed-link.ts";

/*
 * /reset-password (spec §7D.2 "Reset — request → sent → set new → success. Design the token-expired and
 * token-already-used states explicitly"; plan §4.1). A reset link works once: after its form is sent, the same
 * link shows "already used". The record of used links is this server's memory on the preview (a link lasts an
 * hour, so nothing needs to outlive a restart); with Clerk, Clerk keeps it.
 */

export type ResetPageState = "set" | "missing" | "invalid" | "expired" | "used";

export function resetPageState(token: string | null, check: LinkCheck | null, used: boolean): ResetPageState {
  if (!token) return "missing";
  if (!check || !check.ok) return check?.ok === false && check.reason === "expired" ? "expired" : "invalid";
  return used ? "used" : "set";
}

const usedLinks = new Map<string, number>();

/** Marks a link used until it would have expired anyway (expSeconds: the link's own expiry). */
export function markResetUsed(token: string, expSeconds: number, nowMs: number = Date.now()) {
  for (const [k, exp] of usedLinks) if (exp * 1000 <= nowMs) usedLinks.delete(k);
  usedLinks.set(token.split(".")[1] ?? token, expSeconds);
}

export const resetUsed = (token: string) => usedLinks.has(token.split(".")[1] ?? token);

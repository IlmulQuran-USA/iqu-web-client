/*
 * Signed links a family opens without signing in (portal Batch 3; plan
 * §4.3 /p/confirm/[week]: "works signed out from a signed link (HMAC token,
 * 14 days)"). The token holds the family, what it is for and its expiry,
 * signed with HMAC-SHA256 under a key derived from the server secret and a
 * label per purpose, so a confirmation token can never open anything else.
 * The family always comes from the token (or the session), never from the
 * URL path. Web Crypto only: the same code runs in tests and on the server.
 */

export type LinkPurpose = "week-confirm" | "billing" | "password-reset";

export type LinkClaims = { f: string; p: LinkPurpose; w?: string; exp: number };

export const CONFIRM_LINK_DAYS = 14;

const encoder = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function key(secret: string, purpose: LinkPurpose): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const derived = new Uint8Array(await crypto.subtle.sign("HMAC", base, encoder.encode(`iqu-family-link:${purpose}:v1`)));
  return crypto.subtle.importKey("raw", derived, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signLink(claims: LinkClaims, secret: string): Promise<string> {
  const payload = b64url(encoder.encode(JSON.stringify(claims)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret, claims.p), encoder.encode(payload)));
  return `${payload}.${b64url(sig)}`;
}

export type LinkCheck = { ok: true; claims: LinkClaims } | { ok: false; reason: "invalid" | "expired" };

/** Checks a token for one purpose (and one week, for a confirmation). Tampered, malformed or another purpose: invalid. */
export async function verifyLink(token: string | undefined | null, purpose: LinkPurpose, secret: string, nowMs: number = Date.now(), week?: string): Promise<LinkCheck> {
  if (!token || token.length > 1024 || !secret) return { ok: false, reason: "invalid" };
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return { ok: false, reason: "invalid" };
  const sig = fromB64url(signature);
  const body = fromB64url(payload);
  if (!sig || !body) return { ok: false, reason: "invalid" };
  const valid = await crypto.subtle.verify("HMAC", await key(secret, purpose), sig as BufferSource, encoder.encode(payload));
  if (!valid) return { ok: false, reason: "invalid" };
  let claims: LinkClaims;
  try {
    claims = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (!claims || typeof claims.f !== "string" || claims.p !== purpose || typeof claims.exp !== "number") return { ok: false, reason: "invalid" };
  if (week !== undefined && claims.w !== week) return { ok: false, reason: "invalid" };
  if (claims.exp * 1000 <= nowMs) return { ok: false, reason: "expired" };
  return { ok: true, claims };
}

/** The Friday link for one family and week, valid 14 days. */
export function confirmLinkClaims(familyId: string, week: string, nowMs: number = Date.now()): LinkClaims {
  return { f: familyId, p: "week-confirm", w: week, exp: Math.floor(nowMs / 1000) + CONFIRM_LINK_DAYS * 86_400 };
}

/** A password-reset link lasts one hour (spec §7D.2 Reset; the account id in `f`). With Clerk, Clerk issues its own. */
export const RESET_LINK_MINUTES = 60;

export function resetLinkClaims(accountId: string, nowMs: number = Date.now()): LinkClaims {
  return { f: accountId, p: "password-reset", exp: Math.floor(nowMs / 1000) + RESET_LINK_MINUTES * 60 };
}

/** The server secret for family links: IQU_HASH_SECRET when set (live), else the preview password (dev). */
export function linkSecret(env: Record<string, string | undefined> = process.env): string | null {
  const hash = env.IQU_HASH_SECRET?.trim();
  if (hash && hash.length >= 32) return hash;
  const preview = env.PREVIEW_DEFAULT_PASSWORD?.trim();
  return preview ? preview : null;
}

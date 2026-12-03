"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getData } from "@/data";
import { clearOps } from "@/lib/admin/op-store";
import { safeNext } from "@/lib/auth/access";
import { SESSION_COOKIE, SESSION_LONG_S, SESSION_SHORT_S, sameSecret, signSession } from "@/lib/auth/session";
import { clientIp } from "@/lib/server/keys";
import { allow, clientKey } from "@/lib/server/rate-limit";
import { portalAuth, previewPassword } from "@/lib/site-env";
import { PASSWORD_MAX, passwordProblem } from "@/lib/auth/password-rules";
import { markResetUsed, resetPageState, resetUsed } from "@/lib/auth/reset-link";
import { linkSecret, verifyLink } from "@/lib/family/signed-link";

/*
 * Sign-in, sign-out and the password-reset handoff (portal Batch 1). The
 * preview sign-in runs on dev only (src/lib/site-env.ts portalAuth): the four
 * preview accounts and the one password from PREVIEW_DEFAULT_PASSWORD, which
 * is compared in constant time and never logged, echoed or stored. With Clerk
 * (later), sign-in and reset happen in Clerk's own components.
 */

export type SignInState = {
  status: "idle" | "error";
  /** The message shown in the alert above the form. */
  message?: string;
  fields?: { email?: string; password?: string };
  email?: string;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIGN_IN_MESSAGES = {
  mismatch: "That email and password don't match. Check your password or reset it.",
  limited: "Too many tries. Please wait 15 minutes and try again.",
  closed: "Sign-in is being set up. Please try again later.",
  email: "Enter your email address, like name@example.com.",
  password: "Enter your password.",
} as const;

const WINDOW_MS = 15 * 60 * 1000;

export async function signIn(_prev: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(form.get("password") ?? "").slice(0, 256);
  const remember = form.get("remember") === "on";
  const next = String(form.get("next") ?? "");

  const fields: SignInState["fields"] = {};
  if (!EMAIL.test(email)) fields.email = SIGN_IN_MESSAGES.email;
  if (!password) fields.password = SIGN_IN_MESSAGES.password;
  if (fields.email || fields.password) return { status: "error", fields, email };

  if (portalAuth() !== "preview") return { status: "error", message: SIGN_IN_MESSAGES.closed, email };
  const secret = previewPassword() as string;

  // Five tries per 15 minutes, per address and per email: kept in this server's memory only (keyed hashes).
  const ip = clientIp(await headerGetter());
  if ((ip && !allow(`login-ip:${clientKey(ip)}`, 5, WINDOW_MS)) || !allow(`login-email:${clientKey(email)}`, 5, WINDOW_MS)) {
    return { status: "error", message: SIGN_IN_MESSAGES.limited, email };
  }

  const account = await getData().people.accountByEmail(email);
  const ok = (await sameSecret(password, secret)) && account !== null;
  if (!account || !ok) return { status: "error", message: SIGN_IN_MESSAGES.mismatch, email };

  const lifetime = remember ? SESSION_LONG_S : SESSION_SHORT_S;
  const token = await signSession(
    { sub: account.id, email: account.email, name: account.name, roles: account.roles, exp: Math.floor(Date.now() / 1000) + lifetime },
    secret,
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: SESSION_LONG_S } : {}),
  });
  redirect(safeNext(next, account.roles));
}

async function headerGetter() {
  const h = await headers();
  return (name: string) => h.get(name);
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  // The preview session's own changes end with it (owner answer 1).
  await clearOps();
  redirect("/login?signed-out=1");
}

/*
 * Sign-up (spec §7D.2; plan §4.1 /signup): for families enrolled before the portal existed. The rules are the
 * shared ones (src/lib/auth/password-rules.ts), checked here again. Preview: no account can be made from this site,
 * so after the form is sent (never before; owner rule 5) the page says sign-up is being set up and the team will
 * send an invitation. Nothing is stored, and the password is never kept, logged or echoed.
 */
export type SignUpState = {
  status: "idle" | "error" | "setup";
  message?: string;
  fields?: { email?: string; password?: string; phone?: string; consent?: string };
  email?: string;
  phone?: string;
};

const PHONE_DIGITS = 7;

export async function signUp(_prev: SignUpState, form: FormData): Promise<SignUpState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(form.get("password") ?? "").slice(0, PASSWORD_MAX + 1);
  const phone = String(form.get("phone") ?? "").trim().slice(0, 40);
  const consent = form.get("consent") === "on";

  const fields: SignUpState["fields"] = {};
  if (!EMAIL.test(email)) fields.email = SIGN_IN_MESSAGES.email;
  const pw = passwordProblem(password);
  if (pw) fields.password = pw;
  if (phone.replace(/\D/g, "").length < PHONE_DIGITS) fields.phone = "Enter a phone or WhatsApp number with its country code, like +1 (713) 555-0142.";
  if (!consent) fields.consent = "Please agree to the privacy policy and terms to create an account.";
  if (Object.keys(fields).length) return { status: "error", fields, email, phone };

  if (portalAuth() !== "preview") return { status: "error", message: "Sign-up is being set up. Please try again later.", email, phone };
  const ip = clientIp(await headerGetter());
  if (ip && !allow(`signup-ip:${clientKey(ip)}`, 5, WINDOW_MS)) return { status: "error", message: SIGN_IN_MESSAGES.limited, email, phone };
  return { status: "setup", email };
}

/** "Resend the link" on /signup/verify. Preview: no email can be sent, so it says so (after the press). */
export type ResendState = { status: "idle" | "setup" | "error"; at?: number; message?: string };

export async function resendVerification(_prev: ResendState, form: FormData): Promise<ResendState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  if (!EMAIL.test(email)) return { status: "error", at: Date.now(), message: "We don’t know which email to send it to. Please sign up again." };
  return { status: "setup", at: Date.now() };
}

/**
 * The new password on /reset-password. The link is checked again here, and used once: after this form is sent,
 * the same link shows "already used". Preview: the password cannot be changed from this site, so it says so.
 */
export type NewPasswordState = { status: "idle" | "error" | "setup"; message?: string; fields?: { password?: string; confirm?: string } };

export async function setNewPassword(_prev: NewPasswordState, form: FormData): Promise<NewPasswordState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "").slice(0, PASSWORD_MAX + 1);
  const confirm = String(form.get("confirm") ?? "").slice(0, PASSWORD_MAX + 1);
  const secret = linkSecret();
  const check = secret ? await verifyLink(token, "password-reset", secret) : null;
  const state = resetPageState(token || null, check, token ? resetUsed(token) : false);
  if (state !== "set" || !check?.ok) return { status: "error", message: state === "expired" ? "This reset link has expired. Request a new one." : state === "used" ? "This reset link has already been used. Request a new one." : "This reset link doesn’t work. Request a new one." };

  const fields: NonNullable<NewPasswordState["fields"]> = {};
  const pw = passwordProblem(password);
  if (pw) fields.password = pw;
  else if (confirm !== password) fields.confirm = "The two passwords don’t match.";
  if (Object.keys(fields).length) return { status: "error", fields };

  markResetUsed(token, check.claims.exp);
  return { status: "setup" };
}

export type ResetState = { status: "idle" | "error" | "setup"; message?: string; email?: string };

/** The reset request. Preview: no email can be sent, so the page says the step is being set up (after the request, never before). */
export async function requestPasswordReset(_prev: ResetState, form: FormData): Promise<ResetState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  if (!EMAIL.test(email)) return { status: "error", message: SIGN_IN_MESSAGES.email, email };
  return { status: "setup", email };
}

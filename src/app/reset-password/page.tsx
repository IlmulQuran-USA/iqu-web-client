import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AuthLayout, PreviewLabel } from "@/components/portal/AuthLayout";
import { NewPasswordForm } from "@/components/portal/NewPasswordForm";
import { ButtonLink } from "@/components/ui/Button";
import { resetPageState, resetUsed, type ResetPageState } from "@/lib/auth/reset-link";
import { linkSecret, verifyLink } from "@/lib/family/signed-link";
import { pageMetadata } from "@/lib/metadata";
import { portalAuth } from "@/lib/site-env";

/*
 * /reset-password?token= (spec §7D.2 "Reset — request → sent → set new → success. Design the token-expired and
 * token-already-used states explicitly"; plan §4.1; W-AUTH-05, parity audit 3 Dec 2026). The link is signed and
 * lasts an hour (src/lib/family/signed-link.ts, purpose password-reset); it works once. States: set new, expired,
 * already used, and not valid (or no link). Each dead end offers "Send a new link" (/forgot-password).
 */

export const instant = false;

export const metadata = pageMetadata({
  title: "Choose a new password",
  description: "Set a new password for your Ilm-Ul-Quran USA account.",
  path: "/reset-password",
  robots: { index: false, follow: false },
});

const DEAD_ENDS: Record<Exclude<ResetPageState, "set">, { title: string; text: string }> = {
  expired: { title: "This reset link has expired", text: "Reset links last one hour. Request a new one and use it soon after it arrives." },
  used: { title: "This reset link has already been used", text: "Each link works once. If you still need a new password, request a new link." },
  invalid: { title: "This reset link doesn’t work", text: "It may have been copied only in part. Request a new one." },
  missing: { title: "This page needs a reset link", text: "Open the link in the email we sent you, or request a new one." },
};

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  await connection();
  const provider = portalAuth();
  if (!provider) notFound();
  const raw = (await searchParams).token;
  const token = (Array.isArray(raw) ? raw[0] : raw) || null;
  const secret = linkSecret();
  const check = token && secret ? await verifyLink(token, "password-reset", secret) : null;
  const state = resetPageState(token, check, token ? resetUsed(token) : false);

  return (
    <AuthLayout tag={provider === "preview" ? <PreviewLabel /> : undefined}>
      {state === "set" && token ? (
        <>
          <h1 className="font-display text-display-md font-medium text-balance text-ink">Choose a new password</h1>
          <p className="mt-3 text-body-lg text-ink-body">You’ll use it the next time you sign in.</p>
          <div className="mt-8">
            <NewPasswordForm token={token} />
          </div>
        </>
      ) : (
        <>
          <h1 className="font-display text-display-md font-medium text-balance text-ink">{DEAD_ENDS[state as Exclude<ResetPageState, "set">].title}</h1>
          <p className="mt-3 text-body-lg text-ink-body">{DEAD_ENDS[state as Exclude<ResetPageState, "set">].text}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <ButtonLink href="/forgot-password" variant="secondary">
              Send a new link
            </ButtonLink>
            <Link href="/login" className="inline-flex min-h-11 items-center text-body text-link underline underline-offset-2">
              Back to sign in
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}

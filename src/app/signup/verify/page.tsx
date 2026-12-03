import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Alert } from "@/components/portal/Alert";
import { AuthLayout, PreviewLabel } from "@/components/portal/AuthLayout";
import { VerifyResend } from "@/components/portal/VerifyResend";
import { pageMetadata } from "@/lib/metadata";
import { portalAuth } from "@/lib/site-env";

/*
 * /signup/verify (spec §7D.2 "an email-verification screen with resend and cooldown"; plan §4.1; W-AUTH-04,
 * parity audit 3 Dec 2026): "Check your inbox", the address, Resend with a 60 s cooldown. With Clerk, sign-up sends
 * her here with ?email=. On the preview no email is ever sent, so the page says so first (no false "we sent").
 */

export const instant = false;

export const metadata = pageMetadata({
  title: "Check your inbox",
  description: "Confirm your email to finish creating your Ilm-Ul-Quran USA account.",
  path: "/signup/verify",
  robots: { index: false, follow: false },
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function VerifyPage({ searchParams }: PageProps<"/signup/verify">) {
  await connection();
  const provider = portalAuth();
  if (!provider) notFound();
  const raw = (await searchParams).email;
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 254) ?? "";
  const email = EMAIL.test(value) ? value : null;
  const preview = provider === "preview";

  return (
    <AuthLayout tag={preview ? <PreviewLabel /> : undefined}>
      <h1 className="font-display text-display-md font-medium text-balance text-ink">Check your inbox</h1>
      <div className="mt-6 space-y-6 text-body-lg text-ink-body">
        {preview ? <Alert tone="info" title="Preview: this is the page families see after signing up. No email has been sent from this site." /> : null}
        {email ? (
          <p>
            {preview ? "We send" : "We sent"} a link to <span className="font-medium [overflow-wrap:anywhere] text-ink">{email}</span>. Open it to finish creating your account. It can take a few minutes, and it may be in your spam folder.
          </p>
        ) : (
          <p>We send a link to the email you signed up with. Open it to finish creating your account. It can take a few minutes, and it may be in your spam folder.</p>
        )}
        {email ? <VerifyResend email={email} /> : null}
        <p className="text-body">
          Wrong email?{" "}
          <Link href="/signup" className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-2">
            Sign up again
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}

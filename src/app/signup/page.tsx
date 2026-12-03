import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AuthLayout, PreviewLabel } from "@/components/portal/AuthLayout";
import { SignupForm } from "@/components/portal/SignupForm";
import { pageMetadata } from "@/lib/metadata";
import { portalAuth } from "@/lib/site-env";

/*
 * /signup (spec §7D.2; plan §4.1; W-AUTH-03, parity audit 3 Dec 2026): an account for a family that enrolled before
 * the portal existed. A family that has not enrolled yet starts at /enroll instead. Open only where the portal is;
 * never indexed. With Clerk, this becomes Clerk's themed sign-up with the same copy.
 */

export const instant = false;

export const metadata = pageMetadata({
  title: "Create your account",
  description: "Create an account for a family already enrolled at Ilm-Ul-Quran USA.",
  path: "/signup",
  robots: { index: false, follow: false },
});

export default async function SignupPage() {
  await connection();
  const provider = portalAuth();
  if (!provider) notFound();
  return (
    <AuthLayout tag={provider === "preview" ? <PreviewLabel /> : undefined}>
      <h1 className="font-display text-display-md font-medium text-balance text-ink">Create your account</h1>
      <p className="mt-3 text-body-lg text-ink-body">For families already enrolled with us. Use the email you gave when you enrolled.</p>
      <div className="mt-8">
        <SignupForm />
      </div>
    </AuthLayout>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/metadata";
import { isProductionSite } from "@/lib/site-env";
import { fontOptions } from "../options";
import { Specimen } from "../Specimen";

/* /dev/fonts/[a|b|c]: one typography option full width (see ../page.tsx). A 404 on the public site. */

export const metadata: Metadata = pageMetadata({
  title: "Typography option",
  description: "Preview: one font pairing in the site's real content.",
  path: "/dev/fonts",
  robots: { index: false, follow: false },
});

export function generateStaticParams() {
  return fontOptions.map((o) => ({ option: o.id }));
}

export default async function FontOptionPage({ params }: { params: Promise<{ option: string }> }) {
  if (isProductionSite()) notFound();
  const { option } = await params;
  const opt = fontOptions.find((o) => o.id === option);
  if (!opt) notFound();
  return (
    <main className="mx-auto max-w-300 px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/dev/fonts" className="inline-flex min-h-11 items-center text-ui text-link underline underline-offset-2">
        All three options
      </Link>
      <div className="mt-4">
        <Specimen opt={opt} wide />
      </div>
      <p className="mt-6 max-w-measure text-body text-ink-body">{opt.why}</p>
    </main>
  );
}

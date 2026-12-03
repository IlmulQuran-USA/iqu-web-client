import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/metadata";
import { isProductionSite } from "@/lib/site-env";
import { fontOptions } from "./options";
import { Specimen } from "./Specimen";

export const metadata: Metadata = pageMetadata({
  title: "Typography options",
  description: "Preview: three font pairings for the owner to choose from.",
  path: "/dev/fonts",
  robots: { index: false, follow: false },
});

/*
 * /dev/fonts (owner, 3 Dec 2026): the three typography options side by side, in the site's real content.
 * A preview for the owner's choice: shown on dev.ilmulquranus.org and previews, a 404 on the public site
 * (NEXT_PUBLIC_SITE_ENV=production), never indexed. Nothing here changes the site's own fonts.
 * One option full width: /dev/fonts/a, /dev/fonts/b, /dev/fonts/c.
 */
export default function FontsPreviewPage() {
  if (isProductionSite()) notFound();
  return (
    <main className="mx-auto max-w-400 px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-display-md font-medium text-ink">Typography options</h1>
      <p className="mt-3 max-w-measure text-body text-ink-body">
        A preview, not live. Three pairings, each set in the site’s real content. The site keeps its current fonts until one is chosen. Open one full width:{" "}
        {fontOptions.map((o, i) => (
          <span key={o.id}>
            <Link href={`/dev/fonts/${o.id}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
              Option {o.id.toUpperCase()} ({o.name})
            </Link>
            {i < fontOptions.length - 1 ? ", " : "."}
          </span>
        ))}
      </p>
      <div className="mt-8 grid gap-6 xl:grid-cols-3">
        {fontOptions.map((o) => (
          <Specimen key={o.id} opt={o} />
        ))}
      </div>
    </main>
  );
}

"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";

/* Error state for every student page: what happened in plain words, Try again, and a way back. Never a toast. */
export default function StudentError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto w-full max-w-page px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-heading-xl font-medium text-ink md:text-display-md">This page could not load</h1>
      <p className="mt-3 max-w-measure text-body text-ink-body">Nothing was changed or charged. Please try again. If it keeps happening, call or WhatsApp our team.</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
        <Link href="/s/overview" className="inline-flex min-h-11 items-center text-body text-link underline underline-offset-2">
          Back to your overview
        </Link>
        <Link href="/s/help" className="inline-flex min-h-11 items-center text-body text-link underline underline-offset-2">
          Help
        </Link>
      </div>
    </div>
  );
}

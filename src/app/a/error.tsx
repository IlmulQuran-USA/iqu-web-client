"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";

/* Error state for every admin page: what happened in plain words, Try again, and a way back. Never a toast. */
export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto w-full max-w-300 px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-display text-display-md font-medium text-ink">This page could not load</h1>
      <p className="mt-3 max-w-measure text-body text-ink-body">Nothing was changed. Try again, or go back to the live board.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="primary" onClick={reset}>
          Try again
        </Button>
        <Link href="/a/live" className="inline-flex min-h-11 items-center text-body text-link underline underline-offset-2">
          Live board
        </Link>
      </div>
    </div>
  );
}

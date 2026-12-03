"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/*
 * Keeps a live screen current without a reload (plan §1.1, spec §7D.1: the live board is "genuinely live
 * rather than dependent on anyone pressing a button"): the server re-renders the page every 30 seconds while
 * the tab is visible, and at once when the tab comes back. Nothing flashes: React swaps only what changed.
 */
export function LiveRefresh({ every = 30_000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    let timer: number | undefined;
    const start = () => {
      window.clearInterval(timer);
      timer = window.setInterval(() => router.refresh(), every);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
        start();
      } else window.clearInterval(timer);
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, every]);
  return null;
}

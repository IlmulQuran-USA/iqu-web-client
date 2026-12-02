"use client";

import { useSyncExternalStore } from "react";
import { timeIn, untilText } from "@/components/portal/format";

/*
 * The teacher portal's live words (portal Batch 5): "Starts in 12 min",
 * "In class now · 7 min" and the clock in the greeting follow the time
 * without a refresh, on the same 15-second tick as the Join button, so a
 * page left open never contradicts its own button. The first paint uses the
 * server's clock, so it matches the HTML.
 */

const STEP = 15_000;
const subscribe = (tick: () => void) => {
  const t = setInterval(tick, STEP);
  return () => clearInterval(t);
};

function useNow(serverNow: number): number {
  const bucket = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / STEP),
    () => Math.floor(serverNow / STEP),
  );
  return bucket * STEP;
}

/** "8:34 PM" in Dhaka, kept current. */
export function DhakaNow({ serverNow }: { serverNow: number }) {
  return <>{timeIn(new Date(useNow(serverNow)), "Asia/Dhaka")}</>;
}

/**
 * Before the class: "Starts in …" within the day, "Coming up" further out. During it: "In class now · N min".
 * After it, until the status is in: "Ended · status not ready yet".
 */
export function ClassClock({
  startsAt,
  minutes,
  serverNow,
}: {
  startsAt: string;
  minutes: number;
  serverNow: number;
}) {
  const now = useNow(serverNow);
  const start = new Date(startsAt).getTime();
  const end = start + minutes * 60_000;
  if (now >= end)
    return (
      <span className="text-ui text-ink-muted">
        Ended · status not ready yet
      </span>
    );
  if (now >= start) {
    return (
      <span className="inline-flex min-h-7 items-center rounded-chip bg-info-tint px-2.5 text-ui font-medium text-info tabular-nums">
        In class now · {Math.floor((now - start) / 60_000)} min
      </span>
    );
  }
  return (
    <span className="text-ui text-ink-muted tabular-nums">
      {start - now < 86_400_000
        ? `Starts ${untilText(new Date(now), new Date(start))}`
        : "Coming up"}
    </span>
  );
}

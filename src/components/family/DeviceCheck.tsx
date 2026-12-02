"use client";

import { Camera, CircleAlert, CircleCheck, Mic, Wifi } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";

/*
 * The classroom's device check (plan §4.2 /s/classroom: "browser permission
 * checks only, nothing recorded"). Each check asks the browser once and lets
 * go at once: the camera and microphone are opened and closed straight away,
 * nothing is shown, kept or sent. Connection reads what the browser already
 * knows. Every result is in words (colour never carries it alone).
 */

type Result = { ok: boolean; text: string } | null;

async function tryDevice(kind: "video" | "audio"): Promise<Result> {
  if (!navigator.mediaDevices?.getUserMedia) return { ok: false, text: "This browser can’t check it. Zoom will ask when you join." };
  try {
    const stream = await navigator.mediaDevices.getUserMedia(kind === "video" ? { video: true } : { audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true, text: kind === "video" ? "Your camera works." : "Your microphone works." };
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    if (name === "NotAllowedError") return { ok: false, text: "Access was blocked. Allow it in your browser’s site settings, then try again." };
    if (name === "NotFoundError") return { ok: false, text: kind === "video" ? "No camera was found." : "No microphone was found." };
    return { ok: false, text: "It could not be checked. Zoom will ask when you join." };
  }
}

function connection(): Result {
  if (!navigator.onLine) return { ok: false, text: "You are offline. Check your Wi-Fi or data." };
  const type = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
  if (type === "slow-2g" || type === "2g") return { ok: false, text: "Your connection looks slow. Moving closer to the Wi-Fi helps." };
  return { ok: true, text: "You are online." };
}

function Row({ icon, label, result, children }: { icon: ReactNode; label: string; result: Result; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <span className="flex min-w-0 flex-1 basis-56 items-start gap-3">
        <span className="mt-0.5 text-ink-body">{icon}</span>
        <span className="min-w-0">
          <span className="block font-medium text-ink">{label}</span>
          {/* Only the result is announced: the line stays mounted and its text changes. */}
          <span aria-live="polite" className="block">
            {result ? (
              <span className={`mt-0.5 flex items-start gap-1.5 text-ui ${result.ok ? "text-success" : "text-danger"}`}>
                {result.ok ? <CircleCheck aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" /> : <CircleAlert aria-hidden="true" strokeWidth={1.5} className="mt-px size-4 shrink-0" />}
                {result.text}
              </span>
            ) : (
              <span className="mt-0.5 block text-ui text-ink-muted">Not checked yet</span>
            )}
          </span>
        </span>
      </span>
      {children}
    </li>
  );
}

export function DeviceCheck() {
  const [cam, setCam] = useState<Result>(null);
  const [mic, setMic] = useState<Result>(null);
  const [net, setNet] = useState<Result>(null);
  const [busy, setBusy] = useState<"video" | "audio" | null>(null);

  async function run(kind: "video" | "audio") {
    if (busy) return;
    setBusy(kind);
    const r = await tryDevice(kind);
    (kind === "video" ? setCam : setMic)(r);
    setBusy(null);
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-rule">
        <Row icon={<Camera aria-hidden="true" strokeWidth={1.5} className="size-5" />} label="Camera" result={cam}>
          <Button variant="secondary" onClick={() => run("video")} loading={busy === "video"} loadingLabel="Checking the camera">
            Check<span className="sr-only"> the camera</span>
          </Button>
        </Row>
        <Row icon={<Mic aria-hidden="true" strokeWidth={1.5} className="size-5" />} label="Microphone" result={mic}>
          <Button variant="secondary" onClick={() => run("audio")} loading={busy === "audio"} loadingLabel="Checking the microphone">
            Check<span className="sr-only"> the microphone</span>
          </Button>
        </Row>
        <Row icon={<Wifi aria-hidden="true" strokeWidth={1.5} className="size-5" />} label="Connection" result={net}>
          <Button variant="secondary" onClick={() => setNet(connection())}>
            Check<span className="sr-only"> the connection</span>
          </Button>
        </Row>
      </ul>
      <p className="text-ui-sm text-ink-muted">Nothing is recorded or sent: the browser opens the camera or microphone for a moment and closes it again.</p>
    </div>
  );
}

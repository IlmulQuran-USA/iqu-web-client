"use client";

import { Info } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";

/*
 * An action whose service is not connected yet (owner rule 5): the button
 * works, and the step it reaches says "being set up" in place, with focus
 * moved to the note. Never a disabled button ahead of time. Nothing is sent.
 */
export function SetUpButton({ children, note, icon, className }: { children: ReactNode; note: string; icon?: ReactNode; className?: string }) {
  const [shown, setShown] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  return (
    <div className={className}>
      <Button
        variant="secondary"
        iconStart={icon}
        onClick={() => {
          setShown(true);
          requestAnimationFrame(() => ref.current?.focus());
        }}
      >
        {children}
      </Button>
      <div>
        {shown ? (
          <p ref={ref} tabIndex={-1} className="mt-3 flex max-w-measure items-start gap-2 rounded-card bg-info-tint px-4 py-3 text-ui text-ink outline-none">
            <Info aria-hidden="true" strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-info" />
            <span>{note}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

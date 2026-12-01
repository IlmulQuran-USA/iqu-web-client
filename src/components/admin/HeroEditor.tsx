"use client";

import { useState } from "react";
import { ActionForm, Field, inputClass, ReasonFields } from "./ActionForm";

/*
 * The Home hero editor (PRODUCT decision 5): concept A/B/C, headline (≤ 70
 * characters) and subhead (≤ 180), with a live preview of the words. Saved
 * as a setting and logged; the public hero keeps reading src/content/
 * home-hero.ts until the live adapter serves this setting.
 */

const CONCEPTS = [
  { value: "A", label: "A · Editorial (photo beside the words)" },
  { value: "B", label: "B · Teachers (featured instructors; the default)" },
  { value: "C", label: "C · Spacious (large photo)" },
] as const;

export function HeroEditor({ initial }: { initial: { concept: "A" | "B" | "C"; headline: string; subhead: string } }) {
  const [concept, setConcept] = useState(initial.concept);
  const [headline, setHeadline] = useState(initial.headline);
  const [subhead, setSubhead] = useState(initial.subhead);
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <ActionForm hidden={{ k: "settings" }} submit="Save hero" variant="primary" done="Hero saved. The public page switches once the live adapter serves it.">
        <Field label="Concept">
          <select name="concept" value={concept} onChange={(e) => setConcept(e.target.value as "A" | "B" | "C")} className={inputClass}>
            {CONCEPTS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Headline" hint={`${headline.length} of 70 characters`}>
          <input name="headline" maxLength={70} required value={headline} onChange={(e) => setHeadline(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Subhead" hint={`${subhead.length} of 180 characters`}>
          <textarea name="subhead" maxLength={180} rows={3} value={subhead} onChange={(e) => setSubhead(e.target.value)} className={inputClass} />
        </Field>
        <ReasonFields label="Why it changes" />
      </ActionForm>
      <figure aria-label="Preview of the hero words" className="h-fit rounded-card border border-rule bg-paper p-6">
        <figcaption className="eyebrow">Preview · Concept {concept}</figcaption>
        <p className="mt-3 font-display text-display-md font-medium text-balance text-ink">{headline || "Headline"}</p>
        <p className="mt-3 max-w-measure text-body text-ink-body">{subhead}</p>
        <p className="mt-4 text-ui text-ink-muted">{concept === "B" ? "Featured instructors show beside the words." : "Needs a real class photograph before it goes live (no stock photos)."}</p>
      </figure>
    </div>
  );
}

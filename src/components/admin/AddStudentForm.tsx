"use client";

import { useState } from "react";
import { monthlyCourses, monthlyFeeForKey, type CourseId } from "@/content/pricing";
import { ActionForm, Field, inputClass, ReasonFields } from "./ActionForm";

/*
 * Add an existing student (live plugin P11): the live fields and rules
 * (age 4 to 100, a guardian under 18, the course's fewest days, preferred
 * days no more than the classes, the usual class window with its zone, an
 * agreed fee where 0 is a full scholarship, the Zakat tick, the duplicate
 * guard with "Save anyway"), with a summary that follows what is typed.
 * The rules are checked again on the server (src/lib/admin/ops.ts); an
 * admin-added student is an existing student (no free month).
 */

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const ZONES = [
  ["America/New_York", "Eastern (ET)"],
  ["America/Chicago", "Central (CT)"],
  ["America/Denver", "Mountain (MT)"],
  ["America/Phoenix", "Arizona (MST)"],
  ["America/Los_Angeles", "Pacific (PT)"],
  ["America/Anchorage", "Alaska (AKT)"],
  ["America/Halifax", "Atlantic (AT)"],
  ["America/St_Johns", "Newfoundland (NT)"],
] as const;

const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export function AddStudentForm() {
  const [courseId, setCourseId] = useState<CourseId | "">("noorani-qaidah");
  const [days, setDays] = useState(3);
  const [useAgreed, setUseAgreed] = useState(false);
  const [agreed, setAgreed] = useState("");
  const [zakat, setZakat] = useState(false);
  const [preferred, setPreferred] = useState<string[]>([]);

  const course = monthlyCourses.find((c) => c.id === courseId);
  const fee = course ? monthlyFeeForKey(course.priceKey, days) : null;
  const fullCents = fee === null ? null : fee * 100;
  const agreedCents = useAgreed && /^\d+(\.\d{1,2})?$/.test(agreed.trim()) ? Math.round(Number(agreed) * 100) : null;
  const monthly = agreedCents ?? fullCents;
  const reduced = agreedCents !== null && fullCents !== null && agreedCents < fullCents;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <ActionForm hidden={{ k: "student.add", done: "Student added as an existing student (no free month). Send their link from Student billing." }} submit="Add student" variant="primary">
        <fieldset className="space-y-3">
          <legend className="font-display text-heading-md text-ink">Student</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First name">
              <input name="firstName" required autoComplete="off" className={inputClass} />
            </Field>
            <Field label="Last name">
              <input name="lastName" required autoComplete="off" className={inputClass} />
            </Field>
            <Field label="Date of birth" hint="Age 4 to 100. Optional.">
              <input name="dob" type="date" className={inputClass} />
            </Field>
            <Field label="Parent or guardian" hint="Required under 18. Empty for an adult learner.">
              <input name="guardianName" autoComplete="off" className={inputClass} />
            </Field>
            <Field label="Billing email" hint="The payment link and receipts go here. Siblings may share one.">
              <input name="email" type="email" required autoComplete="off" className={inputClass} />
            </Field>
            <Field label="WhatsApp" hint="With country code.">
              <input name="whatsapp" type="tel" required autoComplete="off" className={inputClass} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-3 pt-2">
          <legend className="font-display text-heading-md text-ink">Course</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Course">
              <select name="courseId" value={courseId} onChange={(e) => setCourseId(e.target.value as CourseId | "")} className={inputClass}>
                {monthlyCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
                <option value="">Not decided yet (billing waits)</option>
              </select>
            </Field>
            <Field label="Classes per week" hint={course ? `${course.label}: at least ${course.minDays === 1 ? "1 day" : `${course.minDays} days`}.` : undefined}>
              <input name="days" type="number" min={1} max={7} value={days} onChange={(e) => setDays(Number(e.target.value))} className={inputClass} />
            </Field>
          </div>
          <fieldset>
            <legend className="text-ui font-medium text-ink">Preferred days (no more than the classes per week)</legend>
            <div className="mt-1 flex flex-wrap gap-x-4">
              {WEEKDAYS.map((d) => (
                <label key={d} className="flex min-h-11 items-center gap-2 text-ui text-ink-body">
                  <input type="checkbox" name="preferredDays" value={d} checked={preferred.includes(d)} onChange={(e) => setPreferred((p) => (e.target.checked ? [...p, d] : p.filter((x) => x !== d)))} className="size-4 accent-(--primary)" />
                  {d}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Usual start">
              <input name="from" type="time" className={inputClass} />
            </Field>
            <Field label="Usual end">
              <input name="to" type="time" className={inputClass} />
            </Field>
            <Field label="Time zone">
              <select name="zone" defaultValue="America/Chicago" className={inputClass}>
                {ZONES.map(([z, l]) => (
                  <option key={z} value={z}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-3 pt-2">
          <legend className="font-display text-heading-md text-ink">Fee</legend>
          <label className="flex min-h-11 items-center gap-2 text-ui text-ink">
            <input type="checkbox" name="useAgreed" checked={useAgreed} onChange={(e) => setUseAgreed(e.target.checked)} className="size-4 accent-(--primary)" />
            Agreed monthly fee (instead of the published fee)
          </label>
          {useAgreed ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Agreed fee (USD a month)" hint="0 means a full scholarship. At most $5,000.">
                <input name="agreed" inputMode="decimal" value={agreed} onChange={(e) => setAgreed(e.target.value)} className={inputClass} />
              </Field>
              <label className="flex min-h-11 items-center gap-2 self-end text-ui text-ink">
                <input type="checkbox" name="zakat" checked={zakat} onChange={(e) => setZakat(e.target.checked)} className="size-4 accent-(--primary)" />
                Paid from the Zakat fund
              </label>
            </div>
          ) : null}
          <ReasonFields label="Why this student is added here" />
          <Field label="Note for the team">
            <textarea name="note" rows={3} className={inputClass} />
          </Field>
          <label className="flex min-h-11 items-center gap-2 text-ui text-ink-body">
            <input type="checkbox" name="force" className="size-4 accent-(--primary)" />
            Save anyway if this name and email are already enrolled
          </label>
        </fieldset>
      </ActionForm>

      <aside aria-labelledby="summary-title" className="h-fit rounded-card bg-surface p-5 xl:sticky xl:top-24">
        <h2 id="summary-title" className="font-display text-heading-md text-ink">
          Summary
        </h2>
        <dl className="mt-3 space-y-2 text-ui" aria-live="polite">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Course</dt>
            <dd className="text-right text-ink">{course ? `${course.label}, ${days} days` : "Not decided"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Published fee</dt>
            <dd className="tabular-nums text-ink">{fullCents === null ? (course ? `Not offered at ${days} days` : "—") : usd(fullCents)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Monthly</dt>
            <dd className="tabular-nums font-medium text-ink">{agreedCents === 0 ? "Full scholarship" : monthly === null ? "—" : usd(monthly)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">Fund</dt>
            <dd className="text-ink">{reduced || agreedCents === 0 ? (zakat ? "Zakat" : "Special") : "—"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">First month</dt>
            <dd className="text-ink">Charged (existing student)</dd>
          </div>
        </dl>
      </aside>
    </div>
  );
}

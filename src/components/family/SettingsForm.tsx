"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { saveProfile, type FamilyActionState } from "@/app/actions/family";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import type { FamilyProfile, NotifyEvent } from "@/data/contracts/family";
import { ErrorSummary, Saved, Select } from "./fields";

/*
 * The guardian's profile (plan §4.3 /p/settings): name, phone or WhatsApp,
 * the time zone every time in the portal is shown in, and which notices
 * arrive by email and in the portal. WhatsApp is never automated (PRODUCT:
 * the team copies messages by hand), so it is not a channel here.
 */

const EVENTS: { key: NotifyEvent; label: string; hint: string }[] = [
  { key: "class_change", label: "Class changes", hint: "Make-up classes, new times, the Friday check" },
  { key: "missed_class", label: "Missed classes", hint: "When a class is missed or not held" },
  { key: "payment", label: "Payments", hint: "A reminder before your first payment, receipts, failed payments" },
  { key: "report", label: "Monthly reports", hint: "When a report card is ready" },
  { key: "message", label: "Replies from our team", hint: "When we answer your message" },
];

const nameRule = (v: string) => (v.trim().length > 150 ? "Keep the name under 150 characters." : undefined);
const phoneRule = (v: string) => (v.replace(/\D/g, "").length < 7 ? "Enter a phone or WhatsApp number with its country code, like +1 (713) 555-0142." : undefined);

/** The adult learner has no Friday check (a parent's): her class notices say only what they cover. */
const LEARNER_HINTS: Partial<Record<NotifyEvent, string>> = { class_change: "Make-up classes and new times" };

export function SettingsForm({ profile, email, zones, area = "p" }: { profile: FamilyProfile; email: string; zones: { value: string; label: string }[]; area?: "p" | "s" }) {
  const [state, run, pending] = useActionState<FamilyActionState, FormData>(saveProfile, { status: "idle" });
  const [local, setLocal] = useState<{ fields?: Record<string, string>; at?: number }>({});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields: Record<string, string> = {};
    const name = (form.elements.namedItem("guardianName") as HTMLInputElement).value;
    const phone = (form.elements.namedItem("phone") as HTMLInputElement).value;
    if (!name.trim()) fields.guardianName = "Enter your name.";
    else if (nameRule(name)) fields.guardianName = nameRule(name)!;
    if (phoneRule(phone)) fields.phone = phoneRule(phone)!;
    if (Object.keys(fields).length) return setLocal({ fields, at: Date.now() });
    setLocal({});
    const data = new FormData(form);
    startTransition(() => run(data));
  }

  const summary = (local.at ?? 0) > (state.at ?? 0) ? { fields: local.fields, message: undefined, at: local.at } : state.status === "error" ? { fields: state.fields, message: state.message, at: state.at } : null;
  const errors = summary?.fields ?? {};

  return (
    <form action={run} onSubmit={onSubmit} noValidate className="space-y-8">
      <input type="hidden" name="area" value={area} />
      {summary ? <ErrorSummary fields={summary.fields} message={summary.message} at={summary.at} /> : null}

      <fieldset className="space-y-5">
        <legend className="text-heading-md font-medium text-ink">Your details</legend>
        <TextField id="f-guardianName" name="guardianName" label="Your name" defaultValue={profile.guardianName} autoComplete="name" maxLength={150} validate={nameRule} error={errors.guardianName} />
        <TextField id="f-phone" name="phone" label="Phone or WhatsApp" type="tel" inputMode="tel" defaultValue={profile.phone} autoComplete="tel" hint="With the country code. Our team uses it to reach you." validate={phoneRule} error={errors.phone} />
        <div>
          <p className="text-ui font-medium text-ink">Email</p>
          <p className="mt-1 text-body [overflow-wrap:anywhere] text-ink">{email}</p>
          <p className="mt-1 text-ui text-ink-muted">Your sign-in email. To change it, message our team.</p>
        </div>
        <Select id="f-zone" name="zone" label="Time zone" hint="Every class time in your portal is shown in this zone." defaultValue={profile.zone} error={errors.zone}>
          {zones.map((z) => (
            <option key={z.value} value={z.value}>
              {z.label}
            </option>
          ))}
        </Select>
      </fieldset>

      <fieldset>
        <legend className="text-heading-md font-medium text-ink">Notifications</legend>
        <p className="mt-1 max-w-measure text-ui text-ink-body">Choose how each kind of notice reaches you. WhatsApp messages come from our team in person, never automatically.</p>
        <table className="mt-4 w-full text-left text-ui">
          <thead>
            <tr className="border-b border-rule text-ink-muted">
              <th scope="col" className="pb-2 font-medium">
                Notice
              </th>
              <th scope="col" className="w-20 pb-2 text-center font-medium">
                Email
              </th>
              <th scope="col" className="w-20 pb-2 text-center font-medium">
                In portal
              </th>
            </tr>
          </thead>
          <tbody>
            {EVENTS.map((e) => (
              <tr key={e.key} className="border-b border-rule last:border-b-0">
                <th scope="row" className="py-2 pr-3 align-middle font-normal">
                  <span className="block font-medium text-ink">{e.label}</span>
                  <span className="block text-ui-sm text-ink-muted">{(area === "s" && LEARNER_HINTS[e.key]) || e.hint}</span>
                </th>
                {(["email", "inApp"] as const).map((c) => (
                  <td key={c} className="text-center align-middle">
                    <label className="inline-flex size-11 cursor-pointer items-center justify-center">
                      <input type="checkbox" name={`notify.${e.key}.${c}`} defaultChecked={profile.notify[e.key][c]} className="size-5 accent-(--primary)" />
                      <span className="sr-only">
                        {e.label} by {c === "email" ? "email" : "in-portal notice"}
                      </span>
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending} loadingLabel="Saving">
          Save changes
        </Button>
        <div aria-live="polite">{state.status === "ok" && !summary ? <Saved>{state.message}</Saved> : null}</div>
      </div>
    </form>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { courseById, monthlyCourses } from "@/content/pricing";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionForm, Field, inputClass, ReasonFields } from "@/components/admin/ActionForm";
import { adminContext, AdminShell, adminMeta } from "@/components/admin/AdminPage";
import { AutoSubmitSelect } from "@/components/admin/AutoSubmitSelect";
import { day, money, month, when } from "@/components/admin/format";
import { Facts, Panel } from "@/components/admin/Panel";
import { StatusChip } from "@/components/admin/StatusChip";
import { billingOf, billingRuns, fullFeeCents, nextMonth, priceGuard, STOP_REASONS } from "@/lib/admin/ops";
import { ACTION_LABEL, STATUS_LABEL } from "@/lib/admin/tables";

/*
 * /a/registrations/[ref]: the full record and its fee tools (spec §7D.6
 * registration drawer; live plugin screen P3, in the live order): billing
 * alerts, left / return to billing, existing student, set or change course,
 * agreed fee + fund (a fund change applies to new months only), coupon, add
 * to family billing, the breakdown; Summer payment; "Create the class" with
 * the manual Zoom-link path (spec: design it first); review reasons with
 * Resolve (N7); registration info (the IP country only, never an address);
 * monthly payments; status and admin note; archive, restore, delete; this
 * record's audit trail. Every money action asks for a reason and is logged.
 */

export const instant = false;
export const metadata = adminMeta("Enrollment", "/a/registrations");

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const STATUS_OPTIONS = Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }));

export default async function RegistrationPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const ctx = await adminContext(`/a/registrations/${ref}`);
  const s = ctx.snap;
  const r = s.registrations.find((x) => x.reference === ref);
  if (!r) notFound();
  const b = billingOf(s, r.familyId);
  const fa = s.familyAdmin.find((x) => x.familyId === r.familyId);
  const family = s.families.find((f) => f.id === r.familyId);
  const full = fullFeeCents(r);
  const monthly = r.agreedFeeCents ?? full;
  const open = r.reviewReasons.filter((x) => !x.resolvedAt);
  // The host account defaults to the account the (default) teacher's classes run on.
  const hostDefault = s.teachers.find((t) => t.id === (r.classSetup?.teacherId ?? s.teachers.find((x) => x.status === "active")?.id))?.zoomAccount ?? null;
  const resolved = r.reviewReasons.filter((x) => x.resolvedAt);
  const isMonthly = r.program === "monthly";
  const runs = billingRuns(b);
  // The live price rules (one discount at a time; nothing changes once Stripe bills), as validateOp checks them.
  const guard = (action: Parameters<typeof priceGuard>[2]) => priceGuard(s, r, action) ?? undefined;
  // Card pending is a website enrollment's card step: not offered for a row the team added or imported (live rule).
  const statusOptions = STATUS_OPTIONS.filter((o) => o.value !== "card_pending" || r.createdVia === "public" || r.status === "card_pending");
  const name = `${r.firstName} ${r.lastName}`;
  const line = b?.lines.find((l) => l.studentId === r.studentId && r.studentId);
  const coupons = s.coupons.filter((c) => c.status === "active" && c.expiresOn >= s.anchor && (c.maxUses === 0 || c.used < c.maxUses) && (c.courseKey === "ALL" || (r.courseId && courseById(r.courseId).priceKey === c.courseKey)));
  const families = s.billing.filter((x) => x.familyId !== r.familyId && x.status !== "canceled").map((x) => ({ id: x.familyId, name: s.families.find((f) => f.id === x.familyId)?.guardianName ?? x.familyId }));
  const trail = s.audit.filter((a) => a.entityId === ref);
  const birthday = r.dob ? r.dob.slice(5) === s.anchor.slice(5) : false;

  return (
    <AdminShell ctx={ctx} title={name} current="/a/registrations">
      <nav aria-label="Breadcrumb" className="mb-4 text-ui text-ink-muted">
        <Link href="/a/registrations" className="inline-flex min-h-11 items-center text-link underline underline-offset-2">
          Enrollments
        </Link>{" "}
        / {ref}
      </nav>

      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-pill bg-surface font-display text-heading-md text-ink-body">
            {r.firstName.charAt(0)}
            {r.lastName.charAt(0)}
          </span>
          <div>
            <h1 className="font-display text-display-md font-medium text-ink">{name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-ui text-ink-muted">
              <span>{ref}</span>·<span>{r.program.replace("_", " ")}</span>
              <StatusChip status={r.status} label={STATUS_LABEL[r.status]} />
              {r.archived ? <StatusChip status="archived" /> : null}
              {open.map((x) => (
                <StatusChip key={x.id} status="review" label={`Review: ${x.reason.replace(/_/g, " ")}`} />
              ))}
              {r.dob ? <StatusChip status="dob" tone={birthday ? "info" : "neutral"} label={birthday ? `Birthday today · ${r.age}` : `Age ${r.age}`} /> : null}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {r.archived ? (
            <ActionForm hidden={{ k: "reg.archive", ref, archived: false }} submit="Restore" done="Restored." inline />
          ) : (
            <ActionDialog
              trigger="Archive"
              title={`Archive ${name}?`}
              description="The record moves to the Archived view. Nothing is deleted."
              disabledReason={runs && isMonthly ? "Billing is running for this family: stop billing first." : undefined}
              hidden={{ k: "reg.archive", ref, archived: true, done: "Archived." }}
              submit="Archive"
            />
          )}
          <ActionDialog
            trigger="Delete"
            triggerVariant="ghost"
            title={`Delete ${name}?`}
            description="This cannot be undone. A student with billing history or ledger rows can only be archived. Type the student's full name to confirm."
            hidden={{ k: "reg.delete", ref }}
            submit="Delete for good"
            danger
          >
            <Field label="Full name">
              <input name="typedName" autoComplete="off" className={inputClass} />
            </Field>
          </ActionDialog>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {isMonthly ? (
            <Panel title="Course and tuition" id="tuition">
              <div className="space-y-5">
                {fa?.alerts.filter((a) => !a.reviewed).map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-warning-tint p-3 text-ui">
                    <span className="text-ink">{a.kind === "amount_mismatch" ? "Billing alert: the Stripe amount does not match the fee here." : "Billing alert: two subscriptions for this family."}</span>
                    <ActionForm hidden={{ k: "fam.reviewed", familyId: r.familyId!, alertId: a.id }} submit="Mark as reviewed" done="Marked as reviewed." inline />
                  </div>
                ))}
                {fa?.linkOutdated ? <StatusChip status="link" tone="warning" label="Link outdated: resend" /> : null}

                {r.leftAt ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-surface-2 p-3 text-ui">
                    <span>Left on {when(r.leftAt)}</span>
                    <ActionForm hidden={{ k: "fam.return", ref }} submit="Return to billing" done="Back on billing." inline />
                  </div>
                ) : null}

                <Facts
                  items={[
                    ["Course", r.courseId ? courseById(r.courseId).label : <StatusChip status="needs_course" label="Course missing" />],
                    ["Days a week", r.daysPerWeek],
                    ["Regular tuition", money(full)],
                    ["Reduction", r.agreedFeeCents !== null && full !== null ? money(full - r.agreedFeeCents) : r.couponCode ? "Coupon" : "None"],
                    ["Monthly amount due", <strong key="m">{r.agreedFeeCents === 0 ? "Full scholarship" : money(monthly)}</strong>],
                    ["Fund", r.agreedFeeFund ? `${r.agreedFeeFund === "zakat" ? "Zakat" : "Special"}${r.fundFrom ? ` from ${month(r.fundFrom)}` : ""}` : r.agreedFeeCents !== null ? <StatusChip status="nofund" tone="warning" label="No fund" /> : "—"],
                    ["Coupon", r.couponCode ?? "—"],
                    ["Existing student (no free month)", r.existingStudent === null ? "Not asked" : r.existingStudent ? "Yes" : "No"],
                    ["Help requested", r.helpRequest ? `${r.helpRequest.level === "full" ? "Full scholarship" : `${r.helpRequest.level}% off`}${r.helpRequest.note ? `: “${r.helpRequest.note}”` : ""}` : "No"],
                    ["Family billing", b ? <Link key="f" href={`/a/billing/families/${b.familyId}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-2">{family?.guardianName ?? b.familyId} · {b.status.replace(/_/g, " ")}</Link> : "Not set up"],
                  ]}
                />

                <div className="flex flex-wrap gap-2">
                  <ActionDialog trigger={r.courseId ? "Change course" : "Set course"} title={r.courseId ? "Change course" : "Set course"} description="The price is worked out again from the published fees." disabledReason={guard("course")} hidden={{ k: "reg.course", ref, done: "Course saved." }} submit="Save course">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Course">
                        <select name="courseId" defaultValue={r.courseId ?? ""} className={inputClass}>
                          {monthlyCourses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Days a week">
                        <input name="days" type="number" min={1} max={7} defaultValue={r.daysPerWeek} className={inputClass} />
                      </Field>
                    </div>
                    <ReasonFields />
                  </ActionDialog>

                  <ActionDialog trigger="Agreed fee" title="Agreed monthly fee" description={`The published fee is ${money(full)}. A reduced fee needs a fund. 0 means a full scholarship.`} disabledReason={guard("agreedFee")} hidden={{ k: "reg.agreedFee", ref, done: "Agreed fee saved." }} submit="Save agreed fee">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Agreed fee (USD a month)">
                        <input name="amount" inputMode="decimal" defaultValue={r.agreedFeeCents !== null ? (r.agreedFeeCents / 100).toFixed(2) : ""} className={inputClass} />
                      </Field>
                      <Field label="Fund">
                        <select name="fund" defaultValue={r.agreedFeeFund ?? ""} className={inputClass}>
                          <option value="">No fund</option>
                          <option value="zakat">Zakat</option>
                          <option value="special">Special</option>
                        </select>
                      </Field>
                    </div>
                    <ReasonFields />
                  </ActionDialog>

                  {r.agreedFeeCents !== null ? (
                    <>
                      <ActionDialog trigger="Change fund" title="Change the fund" description={`The new fund applies from ${month(nextMonth(s.now))}. Earlier months keep the fund they were recorded with; the ledger is never rewritten.`} hidden={{ k: "reg.fund", ref, done: "Fund changed for new months." }} submit="Change fund">
                        <Field label="Fund">
                          <select name="fund" defaultValue={r.agreedFeeFund === "zakat" ? "special" : "zakat"} className={inputClass}>
                            <option value="zakat">Zakat</option>
                            <option value="special">Special</option>
                            <option value="">No fund</option>
                          </select>
                        </Field>
                        <ReasonFields />
                      </ActionDialog>
                      <ActionDialog trigger="Clear agreed fee" triggerVariant="ghost" title="Back to the published fee?" disabledReason={guard("clearFee")} hidden={{ k: "reg.agreedFee", ref, clear: true, done: "Agreed fee cleared." }} submit="Clear agreed fee">
                        <ReasonFields />
                      </ActionDialog>
                      {line?.help && b ? (
                        <ActionDialog trigger="End scholarship" triggerVariant="ghost" title="End the scholarship or reduced fee?" description="From the next 1st this student pays the published fee." hidden={{ k: "fam.billing", familyId: b.familyId, action: "end_scholarship", studentId: r.studentId ?? "", done: "Scholarship ended." }} submit="End scholarship">
                          <ReasonFields codes={STOP_REASONS} />
                        </ActionDialog>
                      ) : null}
                    </>
                  ) : null}

                  {r.couponCode ? (
                    <ActionDialog trigger="Remove coupon" triggerVariant="ghost" title="Remove the coupon?" disabledReason={guard("couponRemove")} hidden={{ k: "reg.coupon", ref, remove: true, done: "Coupon removed." }} submit="Remove coupon">
                      <ReasonFields />
                    </ActionDialog>
                  ) : (
                    <ActionDialog trigger="Apply coupon" title="Apply a coupon" description="Active coupons for this course." disabledReason={guard("couponApply") ?? (coupons.length ? undefined : "No active coupon fits this course.")} hidden={{ k: "reg.coupon", ref, done: "Coupon applied." }} submit="Apply coupon">
                      <Field label="Coupon">
                        <select name="code" className={inputClass}>
                          {coupons.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.code} · {c.type === "percent" ? `${c.value}%` : money(c.value)} · {c.occasion}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <ReasonFields />
                    </ActionDialog>
                  )}

                  <ActionDialog trigger="Add to family billing" title="Add to a family's billing (sibling)" description="One subscription per family, one line per child, no sibling discount. At most 6 children." disabledReason={families.length ? undefined : "There is no other family billing to add to."} hidden={{ k: "reg.family", ref, done: "Added to the family's billing." }} submit="Add">
                    <Field label="Family">
                      <select name="familyId" className={inputClass}>
                        {families.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <ReasonFields />
                  </ActionDialog>

                  <ActionDialog trigger={r.existingStudent ? "Not an existing student" : "Mark as existing student"} triggerVariant="ghost" title={r.existingStudent ? "Give the free first month back?" : "Mark as an existing student (no free month)?"} disabledReason={guard("existing")} hidden={{ k: "reg.existing", ref, value: !r.existingStudent, done: "Saved." }} submit="Save">
                    <ReasonFields />
                  </ActionDialog>

                  {!r.leftAt ? (
                    <ActionDialog trigger="Left" triggerVariant="ghost" title={`Mark ${r.firstName} as left?`} hidden={{ k: "fam.left", ref, done: "Marked as left." }} submit="Mark as left">
                      <ReasonFields codes={STOP_REASONS} />
                    </ActionDialog>
                  ) : null}
                </div>
              </div>
            </Panel>
          ) : null}

          {r.summer ? (
            <Panel title="Summer payment">
              <Facts
                items={[
                  ["Admission", r.summer.admission],
                  ["Fee", money(r.summer.feeCents)],
                  ["Paid", money(r.summer.paidCents)],
                  ["Method", r.summer.method ?? "—"],
                  ["Payment status", <StatusChip key="p" status={r.summer.paymentStatus} />],
                ]}
              />
            </Panel>
          ) : null}

          <Panel title="Create the class" id="class">
            {r.classSetup ? (
              <Facts
                items={[
                  ["Teacher", s.teachers.find((t) => t.id === r.classSetup!.teacherId)?.name ?? "—"],
                  ["Days and time", `${r.classSetup.days.join(", ")} · ${r.classSetup.time} CT`],
                  ["Zoom host account", r.classSetup.host ?? "Not chosen"],
                  ["Zoom link", <a key="z" href={r.classSetup.zoomUrl} className="inline-flex min-h-11 items-center text-link underline underline-offset-2 break-all">{r.classSetup.zoomUrl}</a>],
                  ["Meeting id (read only)", r.classSetup.meetingId ?? "—"],
                ]}
              />
            ) : (
              <p className="mb-4 text-ui text-ink-muted">No class yet. Assign a teacher and paste the Zoom meeting link created by hand (the Zoom API is not connected yet).</p>
            )}
            <div className="mt-4">
              <ActionForm hidden={{ k: "reg.class", ref }} submit={r.classSetup ? "Update the class" : "Enroll student"} done="Class saved." variant={r.classSetup ? "secondary" : "primary"}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Teacher">
                    <select name="teacherId" defaultValue={r.classSetup?.teacherId ?? ""} className={inputClass}>
                      {s.teachers.filter((t) => t.status === "active").map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Time (CT)">
                    <input name="time" type="time" defaultValue={r.classSetup?.time ?? r.window?.from ?? "16:00"} className={inputClass} />
                  </Field>
                </div>
                <fieldset className="mt-3">
                  <legend className="text-ui font-medium text-ink">Days</legend>
                  <div className="mt-1 flex flex-wrap gap-x-4">
                    {WEEKDAYS.map((d) => (
                      <label key={d} className="flex min-h-11 items-center gap-2 text-ui text-ink-body">
                        <input type="checkbox" name="days" value={d} defaultChecked={(r.classSetup?.days ?? r.preferredDays).includes(d)} className="size-4 accent-(--primary)" />
                        {d}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {/* W-ADM-03.5 (parity audit, 3 Dec 2026): the account that hosts the meeting, from the pool in Settings. */}
                <Field label="Zoom host account" hint="The account the meeting is made on. Classes longer than 40 minutes need a licensed account.">
                  <select name="host" defaultValue={r.classSetup?.host ?? hostDefault ?? ""} className={inputClass}>
                    <option value="">Not chosen yet</option>
                    {s.zoomAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.id} · {a.licensed ? "licensed" : "basic, 40 min limit"}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Zoom meeting" hint="Paste the link of a meeting made by hand. “Create automatically” arrives when the Zoom API is connected.">
                  <input name="zoomUrl" type="url" inputMode="url" defaultValue={r.classSetup?.zoomUrl ?? ""} placeholder="https://zoom.us/j/…" className={inputClass} />
                </Field>
              </ActionForm>
            </div>
          </Panel>

          <Panel title="Review reasons" id="review">
            {open.length === 0 ? <p className="text-ui text-ink-muted">No open review reasons.</p> : null}
            <ul className="space-y-4">
              {open.map((x) => (
                <li key={x.id} className="rounded-card bg-warning-tint p-3">
                  <p className="text-ui font-medium text-ink">
                    {x.reason.replace(/_/g, " ")}
                    {x.detail ? ` (${x.detail})` : ""} · opened {when(x.openedAt)}
                  </p>
                  <ActionForm hidden={{ k: "reg.resolve", ref, reasonId: x.id }} submit="Resolve" done="Resolved." inline className="mt-2">
                    <Field label="How it was resolved" className="min-w-64 flex-1">
                      <input name="note" required className={inputClass} />
                    </Field>
                  </ActionForm>
                </li>
              ))}
            </ul>
            {resolved.length ? (
              <ul className="mt-4 space-y-2 text-ui text-ink-muted">
                {resolved.map((x) => (
                  <li key={x.id}>
                    Resolved: {x.reason.replace(/_/g, " ")} · {when(x.resolvedAt)} by {x.resolvedBy}: {x.note}
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>

          {b && b.payments.length ? (
            <Panel title="Monthly payments">
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-max text-left text-ui">
                  <thead className="text-ink-muted">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">Month</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Amount</th>
                      <th scope="col" className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.nextChargeOn ? (
                      <tr className="border-t border-rule">
                        <td className="py-2 pr-4">{day(b.nextChargeOn)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{money(b.monthlyCents)}</td>
                        <td className="py-2"><StatusChip status="upcoming" tone="info" label="Upcoming" /></td>
                      </tr>
                    ) : null}
                    {b.payments.slice().sort((x, y) => y.month.localeCompare(x.month)).map((p) => (
                      <tr key={p.id} className="border-t border-rule">
                        <td className="py-2 pr-4">{month(p.month)}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{money(p.amountCents)}</td>
                        <td className="py-2"><StatusChip status={p.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-6">
          <Panel title="Status and note">
            <div className="space-y-4">
              <AutoSubmitSelect name="status" value={r.status} options={statusOptions} hidden={{ k: "reg.status", ref }} label="Status" />
              <ActionForm hidden={{ k: "reg.note", ref }} submit="Save note" done="Note saved.">
                <Field label="Admin note">
                  <textarea name="note" rows={4} defaultValue={r.adminNote} className={inputClass} />
                </Field>
              </ActionForm>
            </div>
          </Panel>
          <Panel title="Contact">
            <Facts
              columns={1}
              items={[
                ["Email", r.email],
                ["WhatsApp", r.whatsapp],
                ["Guardian", r.guardianName ?? "Adult learner"],
                ["Country of residence", r.countryRes],
                ["Country of origin", r.countryOrigin],
              ]}
            />
          </Panel>
          <Panel title="Academic">
            <Facts
              columns={1}
              items={[
                ["Date of birth", r.dob ? `${day(r.dob)} (age ${r.age})` : "—"],
                ["Quran level", r.quranLevel],
                ["Preferred days", r.preferredDays.join(", ")],
                ["Availability", r.window ? `${r.window.from}–${r.window.to} (${r.window.zone})` : "—"],
                ["Class length", r.sessionMinutes ? `${r.sessionMinutes} min` : "—"],
                ["Teacher preference", r.teacherPref?.replace("_", " ")],
                ["Languages", r.languages.join(", ")],
                ["How they heard", r.referral?.replace("_", " / ")],
              ]}
            />
          </Panel>
          <Panel title="Registration info">
            <Facts
              columns={1}
              items={[
                ["Registered", when(r.createdAt)],
                ["Created via", r.createdVia],
                ["Country from IP", r.ipCountry ?? "—"],
                ["Terms accepted", when(r.consents.terms)],
                ["Marketing consent", r.consents.marketing ? "Yes" : "No"],
              ]}
            />
          </Panel>
          <Panel title="Audit trail">
            {trail.length ? (
              <ul className="space-y-2 text-ui">
                {trail.map((a) => (
                  <li key={a.id} className="text-ink-body">
                    <span className="text-ink-muted">{when(a.at)}</span> · {a.actor}: {ACTION_LABEL[a.action] ?? a.action}
                    {a.after ? ` → ${a.after}` : ""}
                    {a.reason ? ` (${a.reason})` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ui text-ink-muted">No changes recorded.</p>
            )}
          </Panel>
        </div>
      </div>
    </AdminShell>
  );
}

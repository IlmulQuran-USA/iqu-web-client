import type { CourseId } from "../../content/pricing.ts";
import type { Fund, HelpLevel } from "../../data/contracts/billing.ts";
import type { RegistrationStatus } from "../../data/contracts/registrations.ts";
import type { OpBody } from "./ops.ts";

/*
 * Admin forms → ops (portal Batch 2). Every admin form posts a hidden `k`
 * (the op kind) and its fields; this turns them into a typed op. Money is
 * typed in dollars and kept in integer cents from here on. Reasons: a reason
 * code from a list plus optional words ("Other: …"). Pure; unit-tested.
 */

type Form = { get(name: string): FormDataEntryValue | null; getAll(name: string): FormDataEntryValue[] };

const str = (f: Form, n: string) => String(f.get(n) ?? "").trim();
const bool = (f: Form, n: string) => ["on", "true", "1", "yes"].includes(str(f, n));
const fund = (f: Form, n = "fund"): Fund | null => (str(f, n) === "zakat" ? "zakat" : str(f, n) === "special" ? "special" : null);

/** "$70.50", "70.5", "70" → 7050; empty → null; anything else → NaN (the rule then refuses it). */
export function dollarsToCents(value: string): number | null {
  const v = value.replace(/[$,\s]/g, "");
  if (!v) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return Number.NaN;
  const [whole, frac = ""] = v.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** A reason from a list ("Other" needs words) or free words. */
export function reasonOf(f: Form): string {
  const code = str(f, "reasonCode");
  const words = str(f, "reason").slice(0, 300);
  if (!code) return words;
  if (code === "Other") return words ? `Other: ${words}` : "";
  return words ? `${code}: ${words}` : code;
}

export function opFromForm(f: Form): OpBody | null {
  const k = str(f, "k");
  const ref = str(f, "ref");
  const familyId = str(f, "familyId");
  const reason = reasonOf(f);
  switch (k) {
    case "reg.status":
      return { k, ref, status: str(f, "status") as RegistrationStatus };
    case "reg.note":
      return { k, ref, note: str(f, "note") };
    case "reg.resolve":
      return { k, ref, reasonId: str(f, "reasonId"), note: str(f, "note") };
    case "reg.existing":
      return { k, ref, value: bool(f, "value"), reason };
    case "reg.course":
      return { k, ref, courseId: str(f, "courseId") as CourseId, days: Number(str(f, "days")), reason };
    case "reg.agreedFee": {
      const clear = bool(f, "clear");
      const cents = clear ? null : dollarsToCents(str(f, "amount"));
      return { k, ref, cents: clear ? null : (cents ?? Number.NaN), fund: fund(f), reason };
    }
    case "reg.fund":
      return { k, ref, fund: fund(f), reason };
    case "reg.coupon":
      return { k, ref, code: bool(f, "remove") ? null : str(f, "code").toUpperCase(), reason };
    case "reg.family":
      return { k, ref, familyId, reason };
    case "reg.archive":
      return { k, ref, archived: bool(f, "archived") };
    case "reg.delete":
      return { k, ref, typedName: str(f, "typedName") };
    case "reg.class":
      return { k, ref, teacherId: str(f, "teacherId"), zoomUrl: str(f, "zoomUrl"), host: str(f, "host"), days: f.getAll("days").map(String), time: str(f, "time") };
    case "fam.link":
      return { k, familyId, channel: str(f, "channel") === "whatsapp" ? "whatsapp" : "email" };
    case "fam.reset":
    case "fam.sync":
      return { k, familyId };
    case "fam.reviewed":
      return { k, familyId, alertId: str(f, "alertId") };
    case "fam.billing":
      return { k, familyId, action: str(f, "action") as "stop", studentId: str(f, "studentId") || undefined, reason };
    case "fam.left":
      return { k, ref, reason };
    case "fam.return":
      return { k, ref };
    case "fam.waive":
      return { k, familyId, month: str(f, "month"), reason };
    case "fam.refund":
      return { k, familyId, paymentId: str(f, "paymentId"), cents: dollarsToCents(str(f, "amount")) ?? Number.NaN, reason };
    case "fam.bulkEmail":
      return { k, familyIds: f.getAll("family").map(String).filter(Boolean) };
    case "billing.create":
      return { k, refs: f.getAll("ref").map(String).filter(Boolean), firstCharge: str(f, "firstCharge"), send: str(f, "send") === "copy" ? "copy" : "email" };
    case "coupon.create": {
      const type = str(f, "type") === "fixed" ? "fixed" : "percent";
      const raw = str(f, "value");
      return {
        k,
        code: str(f, "code"),
        occasion: str(f, "occasion"),
        description: str(f, "description"),
        courseKey: str(f, "courseKey") || "ALL",
        type,
        value: type === "fixed" ? (dollarsToCents(raw) ?? Number.NaN) : Number(raw),
        maxUses: str(f, "maxUses") === "" ? 1 : Number(str(f, "maxUses")),
        expiresOn: str(f, "expiresOn"),
      };
    }
    case "coupon.toggle":
    case "coupon.delete":
      return { k, code: str(f, "code") };
    case "ledger.backfill":
    case "donations.sync":
      return { k };
    case "scholarship": {
      const level = str(f, "level");
      return { k, ref, decision: str(f, "decision") === "approve" ? "approve" : "decline", level: level === "full" ? "full" : level ? (Number(level) as HelpLevel) : null, fund: fund(f), reason };
    }
    case "app.status":
      return { k, target: str(f, "target"), status: str(f, "status") as "new" };
    case "student.add": {
      const agreed = bool(f, "useAgreed") ? dollarsToCents(str(f, "agreed")) : null;
      return {
        k,
        ref: "",
        firstName: str(f, "firstName"),
        lastName: str(f, "lastName"),
        dob: str(f, "dob"),
        preferredDays: f.getAll("preferredDays").map(String),
        window: str(f, "from") && str(f, "to") ? { from: str(f, "from"), to: str(f, "to"), zone: str(f, "zone") || "America/Chicago" } : null,
        force: bool(f, "force"),
        email: str(f, "email"),
        whatsapp: str(f, "whatsapp"),
        guardianName: str(f, "guardianName"),
        courseId: (str(f, "courseId") || null) as CourseId | null,
        days: Number(str(f, "days")),
        agreedCents: agreed === null ? null : Number.isNaN(agreed) ? -1 : agreed,
        zakat: bool(f, "zakat"),
        note: str(f, "note"),
        reason,
      };
    }
    case "teacher.zoom":
      return { k, teacherId: str(f, "teacherId"), account: str(f, "account") };
    case "feedback.note":
      return { k, target: str(f, "target"), note: str(f, "note") };
    case "message.reply":
      return { k, threadId: str(f, "threadId"), text: str(f, "text") };
    case "flag.resolve":
      return { k, target: str(f, "target"), note: str(f, "note") };
    case "settings": {
      const patch: Record<string, unknown> = {};
      if (f.get("countryCheck") !== null) patch.countryCheck = str(f, "countryCheck");
      if (f.get("freePaymentStep") !== null) patch.freePaymentStep = str(f, "freePaymentStep") === "on";
      if (f.get("summerFee") !== null) patch.summerFeeCents = dollarsToCents(str(f, "summerFee"));
      if (f.get("summerSupported") !== null) patch.summerSupportedCents = dollarsToCents(str(f, "summerSupported"));
      if (f.get("zelleEnd") !== null) patch.zelleEndDate = str(f, "zelleEnd") || null;
      if (f.get("receiptsBy") !== null) patch.receiptsBy = str(f, "receiptsBy") === "stripe" ? "stripe" : "iqu";
      if (f.get("present") !== null) patch.thresholds = { presentPercent: Number(str(f, "present")), partialPercent: Number(str(f, "partial")), noShowAlertMinutes: Number(str(f, "noShow")) };
      if (f.get("concept") !== null) patch.homeHero = { concept: str(f, "concept"), headline: str(f, "headline"), subhead: str(f, "subhead") };
      if (f.get("billingDay") !== null) patch.billingDay = Number(str(f, "billingDay"));
      return { k, patch, reason };
    }
    default:
      return null;
  }
}

/** The success messages carry a note for the preview ("Preview: nothing was sent."): a live adapter drops it. */
export function withoutPreviewNote(message: string): string {
  return message.replace(/\s*(Preview: [^.]*\.|\(preview[^)]*\)|In the preview [^.]*\.)/gi, "").trim() || "Saved.";
}

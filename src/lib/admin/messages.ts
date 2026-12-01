import { courseById } from "../../content/pricing.ts";
import type { BillingAccount } from "../../data/contracts/billing.ts";
import type { Family, Student } from "../../data/contracts/people.ts";

/*
 * The family page's message card (live plugin P7: four kinds of message, a
 * Copy button, Open in WhatsApp and "Mark as sent on WhatsApp"). The admin
 * sends it by hand; nothing is sent automatically (spec: no automated
 * WhatsApp). Warm, plain words for a family; amounts in USD, dates as
 * 1 Jan 2027, the billing day always the 1st (K1). A fully funded child is
 * named as covered by a scholarship, never as a $0 line. Pure.
 */

export type MessageKind = "new" | "reminder" | "problem" | "current";

export const MESSAGE_KINDS: { kind: MessageKind; label: string }[] = [
  { kind: "new", label: "Payment link (new family)" },
  { kind: "reminder", label: "Reminder: link not used yet" },
  { kind: "problem", label: "Payment problem" },
  { kind: "current", label: "Manage billing (current family)" },
];

/** The kind that fits the family's billing status. */
export function messageKindFor(b: BillingAccount): MessageKind {
  if (b.status === "past_due" || b.status === "unpaid" || b.owedMonths.length) return "problem";
  if (b.status === "link_sent") return "reminder";
  if (b.status === "not_sent") return "new";
  return "current";
}

const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayText = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`;
const monthText = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

export function paymentMessage(
  kind: MessageKind,
  { family, billing, students, link, firstCharge }: { family: Pick<Family, "guardianName">; billing: BillingAccount; students: Pick<Student, "id" | "firstName">[]; link: string; firstCharge: string | null },
): string {
  const greeting = `As-salamu alaykum ${family.guardianName.split(" ")[0]},`;
  const nameOf = (id: string) => students.find((s) => s.id === id)?.firstName ?? "your child";
  const paying = billing.lines.filter((l) => l.monthlyCents > 0);
  const covered = billing.lines.filter((l) => l.monthlyCents === 0);
  const lines = paying.map((l) => `• ${nameOf(l.studentId)}: ${courseById(l.courseId).label}, ${l.daysPerWeek} days a week, ${usd(l.monthlyCents)} a month${l.help ? ` (help with fees: ${l.help.level === "full" ? "full" : `${l.help.level}%`})` : ""}`);
  const coveredLine = covered.length ? `${covered.map((l) => nameOf(l.studentId)).join(" and ")}'s classes are fully covered by a scholarship.` : null;
  const total = `Monthly total: ${usd(billing.monthlyCents)}, charged on the 1st of each month.`;
  const close = ["If you have any questions, just reply here and we will help, in sha Allah.", "", "JazakAllahu khairan,", "Ilm-Ul-Quran USA"];

  const body: (string | null)[] = (() => {
    switch (kind) {
      case "new":
        return [
          "Thank you for enrolling with Ilm-Ul-Quran USA. Here is your secure link to set up monthly tuition:",
          "",
          link,
          "",
          ...lines,
          coveredLine,
          total,
          firstCharge ? `First payment: ${dayText(firstCharge)}.` : null,
        ];
      case "reminder":
        return [
          "A gentle reminder: monthly tuition has not been set up yet. The secure link is here:",
          "",
          link,
          "",
          ...lines,
          coveredLine,
          total,
          firstCharge ? `First payment: ${dayText(firstCharge)}.` : null,
        ];
      case "problem": {
        const owed = billing.owedMonths.reduce((s, m) => s + m.amountCents, 0);
        return [
          "We could not take this month's tuition payment. Please update your card or bank details here:",
          "",
          link,
          "",
          owed ? `Amount still owed: ${usd(owed)} (${billing.owedMonths.map((m) => monthText(m.month)).join(", ")}).` : null,
          total,
          "If something has changed for your family, please tell us. We are here to help.",
        ];
      }
      case "current":
        return ["Here is your secure link to see receipts or update your payment method:", "", link, "", ...lines, coveredLine, total];
    }
  })();

  return [greeting, "", ...body.filter((x): x is string => x !== null), "", ...close].join("\n");
}

/** wa.me link with the message filled in; the admin presses send in WhatsApp themselves. Null without a usable number. */
export function whatsappHref(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

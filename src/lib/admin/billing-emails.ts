import { courseById } from "../../content/pricing.ts";
import { site } from "../../content/site.ts";
import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import type { BillingAccount, Payment } from "../../data/contracts/billing.ts";
import { render, type Email, type Layout, type Row } from "../server/enroll/messages.ts";
import { dayText, failedSentence, firstPaymentText, kidsText, LONG_MONTHS, messageKindFor, usd, type MessageKind } from "./messages.ts";

/*
 * The family billing emails, in the live text (iqu-registration 3.7.22, read-only, 3 Dec 2026; parity audit gaps 7,
 * 8 and 9): the four emails an admin sends from the family page or in bulk (IQU_Billing_Send::email_content: E12
 * setup, E13 problem, E14 stopped, E15 account), the payment-link reminders at 3 and 7 days (IQU_Billing_Chase::
 * reminder_email: E6, E7) and the IQU receipt (IQU_Billing_Receipt::content: E11). Same subjects, titles,
 * preheaders, rows, steps, buttons and "Good to know" lines as live, in the site's layout (render), without the
 * enrolment hadith, as live. Our own rules on top: dates as 1 Jan 2027, the billing day always the 1st (K1), and a
 * family whose children are all on a full scholarship never reads a $0 tuition.
 *
 * Pure: the admin pages show them as a preview (nothing is sent in the preview); the live adapter sends the same
 * Email through the outbox.
 */

const ORG = site.name;
const BURDEN = "If paying online is difficult, or the fee is a burden right now, please talk to us — no child's place is ever affected by cost.";

export type BillingEmailFacts = {
  /** The family's billing email; null or invalid blocks the email (live is_email). */
  to: string | null;
  guardianName: string;
  billing: BillingAccount;
  /** The students on this billing, in line order. */
  students: { id: string; firstName: string; lastName: string; reference: string | null }[];
  /** The family's private link (https). */
  link: string;
  /** Settings "Zelle end date" (YYYY-MM-DD) or null. */
  zelleEnd: string | null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Live send_email's first check: "This family has no valid email address." */
export function emailBlockedReason(to: string | null | undefined): string | null {
  return to && EMAIL.test(to.trim()) ? null : "This family has no valid email address.";
}

const studentOf = (f: BillingEmailFacts, id: string) => f.students.find((s) => s.id === id);
const kidsOf = (f: BillingEmailFacts) => kidsText(f.billing.lines.map((l) => studentOf(f, l.studentId)?.firstName ?? "your child"));
/** Live greeting_name: the guardian's first name, else the first student's. */
const greetingOf = (f: BillingEmailFacts) => {
  const name = f.guardianName.trim().split(" ")[0] || f.students[0]?.firstName || "";
  return `Assalamu alaikum${name ? ` ${name}` : ""},`;
};
const allCovered = (b: BillingAccount) => b.lines.length > 0 && b.lines.every((l) => l.monthlyCents === 0);

/** Live student_rows: "Student(s)" with their enrolment numbers, then one "Course" row per student. */
export function studentRows(f: BillingEmailFacts): Row[] {
  const lines = f.billing.lines;
  const names = lines.map((l) => {
    const s = studentOf(f, l.studentId);
    return s ? `${s.firstName} ${s.lastName}`.trim() + (s.reference ? ` (${s.reference})` : "") : "";
  });
  const rows: Row[] = [[lines.length > 1 ? "Students" : "Student", names.filter(Boolean).join(", ")]];
  for (const l of lines) {
    const course = `${courseById(l.courseId).label} · ${l.daysPerWeek} ${l.daysPerWeek === 1 ? "class" : "classes"} a week`;
    rows.push([lines.length > 1 ? `Course — ${studentOf(f, l.studentId)?.firstName ?? ""}` : "Course", course]);
  }
  return rows;
}

/** Live account_discount_label: the one label all discounted students share, else "Discount". */
function discountLabel(b: BillingAccount): string {
  const labels = new Set(b.lines.filter((l) => l.monthlyCents < l.fullCents).map((l) => (l.help ? (l.help.fund === "zakat" ? "Zakat Fund support" : "Agreed reduced fee") : "Discount")));
  return labels.size === 1 ? [...labels][0] : "Discount";
}

/** Live tuition_rows: the tuition, and with a discount its row and the monthly payment after it. Never "$0". */
export function tuitionRows(b: BillingAccount): Row[] {
  if (allCovered(b)) return [["Monthly tuition", "Covered by a scholarship"]];
  const gross = b.lines.reduce((s, l) => s + l.fullCents, 0);
  const disc = gross - b.monthlyCents;
  return disc > 0
    ? [
        ["Monthly tuition", usd(gross)],
        [discountLabel(b), `−${usd(disc)}`],
        ["Your monthly payment", usd(b.monthlyCents)],
      ]
    : [["Monthly tuition", usd(b.monthlyCents)]];
}

/** "Visa •••• 4242" · "US bank account •••• 6789" (live payment_method_label). */
export function methodLabel(b: BillingAccount): string {
  if (!b.method) return "";
  return `${b.method.kind === "bank" ? b.method.brand || "US bank account" : b.method.brand} •••• ${b.method.last4}`;
}

const email = (to: string | null, subject: string, l: Layout): Email => ({ to: to ?? "", subject, ...render(l) });
const base = (f: BillingEmailFacts): Pick<Layout, "greeting" | "signOff" | "hadith" | "policies" | "private" | "details" | "next"> => ({
  greeting: greetingOf(f),
  signOff: true,
  hadith: false,
  policies: true,
  private: true,
  details: [],
  next: [],
});

/** E12–E15: the email of the kind that fits the family's status (live email_content, by message_kind). */
export function billingEmail(kind: MessageKind, f: BillingEmailFacts): Email {
  const b = f.billing;
  const kids = kidsOf(f);
  const amount = usd(b.monthlyCents);
  const method = methodLabel(b);
  const rows = studentRows(f);

  if (kind === "setup") {
    const first = b.nextChargeOn;
    const free = Boolean(b.freeMonth);
    return email(f.to, `Action needed: set up ${kids}'s monthly tuition — ${ORG}`, {
      ...base(f),
      title: "Monthly tuition set-up",
      preheader: `Add a US bank account or card once.${first ? ` Nothing is charged before ${dayText(first)}.` : ""}`,
      helpNote: BURDEN,
      intro: [
        "We hope you and your family are well.",
        free
          ? `Welcome to ${ORG}! The first month of classes is free. After that, tuition for ${kids} will be collected automatically each month, so there is nothing to remember and nothing to transfer.`
          : `Starting this month, tuition for ${kids} will be collected automatically each month — no reminders and no transfers.`,
      ],
      details: [
        ...rows,
        ...tuitionRows(b),
        ...(free ? ([["First month", "Free"]] as Row[]) : []),
        ...(first ? ([["First payment", firstPaymentText(b, first)]] as Row[]) : []),
        ...(first && !allCovered(b) ? ([["After that", `${amount} on the 1st of each month`]] as Row[]) : []),
        ["Pay with", "US bank account (recommended) or card"],
      ],
      nextTitle: "What you need to do",
      next: ['Press "Set up monthly tuition" below.', "Add a US bank account or card on Stripe's secure page (about 2 minutes).", "That's all — you will receive a receipt by email after every payment."],
      action: { label: "Set up monthly tuition", href: f.link },
      good: [
        first ? (free ? `Your first month is free — nothing is charged before ${dayText(first)}.` : `Nothing is charged before ${dayText(first)}.`) : "",
        "You can change your bank account or card at any time from your private billing page.",
        "To pause or stop classes, please tell us at least 7 days before the next payment.",
        f.zelleEnd ? `From ${dayText(f.zelleEnd)}, tuition can no longer be sent by Zelle.` : "",
      ].filter(Boolean),
    });
  }

  if (kind === "problem") {
    const pastDue = b.status === "past_due";
    return email(f.to, `Action needed: ${kids}'s tuition payment did not go through — ${ORG}`, {
      ...base(f),
      title: "Tuition payment did not go through",
      preheader: `The tuition payment of ${amount} for ${kids} did not go through.`,
      helpNote: "If paying is difficult right now, or the fee is a burden, please reply and we will sort it out together. No child's place is ever affected by cost.",
      intro: [`We wanted to let you know that the tuition payment of ${amount} for ${kids} did not go through.`],
      details: [...rows, ["Amount", amount], ["Paying with", method], ["Status", pastDue ? "Not paid yet — we will try again automatically" : "Not paid yet"]],
      nextTitle: "What you need to do",
      next: ['Press "Pay or update my card" below.', "Pay the amount now, or switch to a different US bank account or card.", "That's all — you will receive a receipt by email once it is paid."],
      action: { label: "Pay or update my card", href: f.link },
      good: [
        pastDue ? "We will try again automatically, so if the account now has enough money you do not need to do anything." : "",
        failedSentence(b) ?? "",
        "You can change your bank account or card at any time from your private billing page.",
      ].filter(Boolean),
    });
  }

  if (kind === "stopped") {
    return email(f.to, `Monthly tuition for ${kids} has stopped — ${ORG}`, {
      ...base(f),
      title: "Monthly tuition stopped",
      preheader: `Monthly tuition billing for ${kids} has stopped. Nothing more will be charged.`,
      helpNote: "If you would like to restart classes, or if this was a mistake, please contact us.",
      intro: [`Monthly tuition billing for ${kids} has now stopped, and nothing more will be charged.`],
      details: [...rows, ["Status", "Stopped — nothing more will be charged"]],
      action: { label: "See my payments", href: f.link },
      good: ["You can still see your past payments and download receipts on your private billing page."],
    });
  }

  // account: the billing page
  const next = b.nextChargeOn && b.status !== "canceled" && !allCovered(b) ? dayText(b.nextChargeOn) : "";
  return email(f.to, `Your family's billing page — ${ORG}`, {
    ...base(f),
    title: "Your billing page",
    preheader: `Your family's private billing page for ${kids}.`,
    helpNote: BURDEN,
    intro: [`Here is your family's private billing page for ${kids}.`, "On this page you can see every payment, download receipts, and change your bank account or card at any time."],
    details: [...rows, ...tuitionRows(b), ["Next payment", next], ["Paying with", method]],
    action: { label: "Open my billing page", href: f.link },
    good: ["You can change your bank account or card at any time from your private billing page.", "To pause or stop classes, please tell us at least 7 days before the next payment."],
  });
}

/** The email Send email sends today: the kind that fits the status (live: email_content uses message_kind). */
export function familyEmailFor(f: BillingEmailFacts): Email {
  return billingEmail(messageKindFor(f.billing), f);
}

/** E6 (3 days, `last` false) and E7 (7 days, `last` true): the same private link, while the card is still not added. */
export function linkReminderEmail(f: BillingEmailFacts, last: boolean): Email {
  const kids = kidsOf(f);
  const first = f.billing.nextChargeOn;
  const day = first ? dayText(first) : "";
  return email(f.to, last ? `Reminder: please set up ${kids}'s monthly tuition — ${ORG}` : `Reminder: one step left for ${kids}'s monthly tuition — ${ORG}`, {
    ...base(f),
    title: last ? "A gentle reminder" : "One step left",
    preheader: `Add a US bank account or card once for ${kids}'s monthly tuition.${day ? ` Nothing is charged before ${day}.` : ""}`,
    helpNote: BURDEN,
    intro: [`We recently sent you a link to set up monthly tuition for ${kids}. It only takes about 2 minutes, and there is just one step left.`],
    details: [...studentRows(f), ...tuitionRows(f.billing), ...(day ? ([["First payment", day]] as Row[]) : [])],
    nextTitle: "What you need to do",
    next: ['Press "Set up monthly tuition" below.', "Add a US bank account or card on Stripe's secure page.", "That's all — you will receive a receipt by email after every payment."],
    action: { label: "Set up monthly tuition", href: f.link },
    good: [day ? `Nothing is charged before ${day}.` : "Nothing is charged today.", last ? "If you have already done this, thank you — you can ignore this message." : ""].filter(Boolean),
  });
}

/** One paid invoice for the receipt (E11). */
export type ReceiptFacts = {
  payment: Pick<Payment, "month" | "amountCents" | "on">;
  receiptNo: string;
  /** Stripe's hosted invoice page (https), or null. */
  invoiceUrl: string | null;
  /** The same payment also paid earlier months (live 3.7.14: their own rows, shown and in the total). */
  earlier?: { month: string; amountCents: number }[];
  /** "Today" for the "Next payment" line (only a date still ahead is named). */
  today: string;
};

const monthName = (ym: string) => LONG_MONTHS[Number(ym.slice(5, 7)) - 1] ?? "";
const monthLabel = (ym: string) => `${monthName(ym)} ${ym.slice(0, 4)}`;
/** The tuition period of a calendar month: "1 Dec – 31 Dec 2026" (the billing day is the 1st, K1). */
function periodOf(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const short = dayText(`${ym}-01`).split(" ")[1];
  return `1 ${short} – ${last} ${short} ${y}`;
}

/** E11: the IQU-branded receipt after a paid invoice (live IQU_Billing_Receipt::content). */
export function receiptEmail(f: BillingEmailFacts, r: ReceiptFacts): Email {
  const b = f.billing;
  const kids = kidsOf(f);
  const month = monthName(r.payment.month);
  const due = r.payment.amountCents;
  const gross = b.lines.reduce((s, l) => s + l.fullCents, 0);
  const disc = gross - b.monthlyCents;
  // The discount only when the account's fee adds up to this invoice (live).
  const money: Row[] = disc > 0 && gross - disc === due ? [["Amount", usd(gross)], [discountLabel(b), `−${usd(disc)}`]] : [["Amount", usd(due)]];
  let paid = due;
  for (const e of r.earlier ?? []) {
    money.push([`Earlier month: ${monthLabel(e.month)}`, usd(e.amountCents)]);
    paid += e.amountCents;
  }
  const amount = usd(paid);
  money.push(["Total paid", amount]);
  const date = dayText(r.payment.on.slice(0, 10));
  const method = methodLabel(b);
  const next = b.nextChargeOn && b.status !== "canceled" && b.nextChargeOn > r.today ? `Next payment: ${usd(b.monthlyCents)} on ${dayText(b.nextChargeOn)}.` : "";

  return email(f.to, `Receipt — ${kids}'s ${month ? `${month} ` : ""}tuition, ${amount}`, {
    ...base(f),
    title: "",
    preheader: `We received ${amount}${month ? ` for ${month} tuition` : ""}. Thank you.`,
    top: { badge: "Payment received", amount: `${amount} paid`, sub: [date, method].filter(Boolean).join(" · ") },
    helpNote: "Contact us:",
    intro: [`JazakAllahu khayran — we received the ${month ? `${month} ` : ""}tuition payment for ${kids}. Here is your receipt.`],
    details: [["Receipt no.", r.receiptNo], ["Date paid", date], ["Paid with", method], ...studentRows(f), ["Tuition period", periodOf(r.payment.month)], ...money],
    after: next ? [next] : [],
    action: r.invoiceUrl ? { label: "View invoice", href: r.invoiceUrl } : { label: "Open your billing page", href: f.link },
    action2: r.invoiceUrl ? { label: "Open your billing page", href: f.link } : undefined,
    footerNote: "This is a receipt for tuition. It is not a donation receipt.",
  });
}

/* ── From the admin data ──────────────────────────────────────────────── */

/** The sample link the preview shows (https, so the button renders); the live adapter passes the signed link. */
export const PREVIEW_LINK = `https://${site.domain}/billing/sample-link`;

/** The facts for one family from the admin data. Null when the family has no billing. */
export function emailFactsFor(s: AdminSnapshot, familyId: string, link = PREVIEW_LINK): BillingEmailFacts | null {
  const billing = s.billing.find((b) => b.familyId === familyId);
  if (!billing) return null;
  const family = s.families.find((f) => f.id === familyId);
  const regOf = (id: string) => s.registrations.find((r) => r.studentId === id || r.reference === id);
  const students = billing.lines.map((l) => {
    const st = s.students.find((x) => x.id === l.studentId);
    const r = regOf(l.studentId);
    return { id: l.studentId, firstName: st?.firstName ?? r?.firstName ?? "", lastName: st?.lastName ?? r?.lastName ?? "", reference: r?.reference ?? null };
  });
  const guardianName = family?.guardianName ?? regOf(billing.lines[0]?.studentId ?? "")?.guardianName ?? "";
  return { to: family?.email ?? null, guardianName, billing, students, link, zelleEnd: s.settings.zelleEndDate || null };
}

/** At most this many families in one "Send email to selected" (live BULK_MAX). */
export const BULK_MAX = 25;

export type BulkOutcome = { familyId: string; who: string; sent: boolean; text: string; subject: string | null };

/**
 * What "Send email to selected" does for one family (live handle_bulk_email): not found, every student Left or
 * Archived, or no valid email address → not sent, with the live reason; otherwise the email of its kind is sent.
 */
export function bulkOutcome(s: AdminSnapshot, familyId: string): BulkOutcome {
  const f = emailFactsFor(s, familyId);
  if (!f) return { familyId, who: `Billing record ${familyId}`, sent: false, text: "Not sent — billing record not found.", subject: null };
  const who = f.guardianName || f.students.map((x) => `${x.firstName} ${x.lastName}`).join(", ") || familyId;
  // Live treats a record with no students as "not found"; the record is there, so say what is true.
  if (!f.billing.lines.length) return { familyId, who, sent: false, text: "Not sent — no students are on this billing record.", subject: null };
  const open = f.billing.lines.some((l) => {
    const r = s.registrations.find((x) => x.studentId === l.studentId || x.reference === l.studentId);
    return !r || (!r.leftAt && !r.archived);
  });
  if (!open) return { familyId, who, sent: false, text: "Not sent — every student in this family is marked Left or Archived.", subject: null };
  const blocked = emailBlockedReason(f.to);
  if (blocked) return { familyId, who, sent: false, text: `Not sent — ${blocked}`, subject: null };
  const e = familyEmailFor(f);
  return { familyId, who, sent: true, text: `Sent to ${f.to}.`, subject: e.subject };
}

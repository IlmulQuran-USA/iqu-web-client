import { socialLinks } from "../../content/navigation.ts";
import { site } from "../../content/site.ts";
import type { BillingAccount } from "../../data/contracts/billing.ts";
import type { Family, Student } from "../../data/contracts/people.ts";

/*
 * The family page's message card (live plugin P7: a message of the kind that fits the family, Copy, Open in
 * WhatsApp and "Mark as sent on WhatsApp"). The admin sends it by hand; nothing is sent automatically (spec: no
 * automated WhatsApp). The texts are the live plugin's own (IQU_Billing_Send::message_text, iqu-registration
 * 3.7.22, read 3 Dec 2026; parity audit gap 13): four kinds (setup, account, problem, stopped), paragraphs joined by
 * a blank line, "Assalamu alaikum {name}," first, then the contact block and "Jazakum Allahu khayran,\nIlm-Ul-Quran
 * USA". Amounts in USD, dates as 1 Jan 2027, the billing day always the 1st (K1). A family whose children are all
 * covered by a scholarship is never shown a $0 tuition. Pure.
 */

export type MessageKind = "setup" | "account" | "problem" | "stopped";

export const MESSAGE_KINDS: { kind: MessageKind; label: string }[] = [
  { kind: "setup", label: "Set up monthly tuition" },
  { kind: "account", label: "Billing page" },
  { kind: "problem", label: "Payment problem" },
  { kind: "stopped", label: "Billing stopped" },
];

/**
 * The kind that fits the family's billing status (live message_kind: by status only). "ending" still bills until
 * its end date, so it gets the billing page, as live; months still owed do not change the kind.
 */
export function messageKindFor(b: BillingAccount): MessageKind {
  if (b.status === "not_sent" || b.status === "link_sent") return "setup";
  if (b.status === "past_due" || b.status === "unpaid" || b.status === "paused") return "problem";
  if (b.status === "canceled") return "stopped";
  return "account";
}

export const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const dayText = (ymd: string) => `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${ymd.slice(0, 4)}`;

/** Live IQU_Billing_Arrears::first_payment: a month missed before the card is added is charged with the first payment. */
export function firstPaymentText(billing: BillingAccount, firstCharge: string): string {
  const owed = billing.owedMonths.reduce((s, m) => s + m.amountCents, 0);
  return owed && !billing.freeMonth
    ? `${dayText(firstCharge)} — ${usd(billing.monthlyCents + owed)} (${monthsLabel([firstCharge, ...billing.owedMonths.map((m) => m.month)])})`
    : `${dayText(firstCharge)} (${monthsLabel([firstCharge])})`;
}

/** Live IQU_Billing_Arrears::failed_sentence: an unpaid month is charged together with the next one. */
export function failedSentence(billing: BillingAccount): string | null {
  return (billing.status === "past_due" || billing.status === "unpaid") && billing.nextChargeOn
    ? `If it is still unpaid, it will be charged together with next month's tuition on ${dayText(billing.nextChargeOn)}.`
    : null;
}
/** Live months_label: "November tuition" · "October and November tuition" (earliest first, each month once). */
export function monthsLabel(months: string[]): string {
  const names = [...new Set(months.map((m) => m.slice(0, 7)))].sort().map((m) => LONG_MONTHS[Number(m.slice(5, 7)) - 1]);
  return names.length ? `${kidsText(names)} tuition` : "";
}

/** "Amina" · "Amina and Yusuf" · "Amina, Yusuf and Maryam". */
export function kidsText(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "your child";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The IQU_Contact text block: "Need help? Contact us:" then email, WhatsApp, Facebook, one per line; a missing one is left out. */
export function contactBlock(): string {
  const facebook = socialLinks.find((l) => l.label === "Facebook")?.href;
  const lines = [site.email && `Email: ${site.email}`, site.whatsapp && `WhatsApp: ${site.whatsapp.display}`, facebook && `Facebook: ${facebook}`].filter(Boolean);
  return lines.length ? ["Need help? Contact us:", ...lines].join("\n") : "";
}

export function paymentMessage(
  kind: MessageKind,
  {
    family,
    billing,
    students,
    link,
    firstCharge,
    zelleEnd = null,
  }: {
    family: Pick<Family, "guardianName">;
    billing: BillingAccount;
    students: Pick<Student, "id" | "firstName">[];
    link: string;
    firstCharge: string | null;
    /** Settings "Zelle end date" (YYYY-MM-DD), as live: the line shows whenever a date is set; null leaves it out. */
    zelleEnd?: string | null;
  },
): string {
  const nameOf = (id: string) => students.find((s) => s.id === id)?.firstName ?? "your child";
  const kids = kidsText(billing.lines.map((l) => nameOf(l.studentId)));
  const covered = billing.lines.filter((l) => l.monthlyCents === 0);
  const allCovered = billing.lines.length > 0 && covered.length === billing.lines.length;
  const amount = allCovered ? "covered by a scholarship" : usd(billing.monthlyCents);
  // Part covered: name who is covered, so no child reads as a $0 line.
  const coveredLine = covered.length && !allCovered ? `${kidsText(covered.map((l) => nameOf(l.studentId)))}'s classes are fully covered by a scholarship.` : null;
  const free = Boolean(billing.freeMonth);
  const firstLine = firstCharge ? `First payment: ${firstPaymentText(billing, firstCharge)}` : null;
  const failedLine = failedSentence(billing);
  // Live greeting_name: the guardian's first name, else the first student's.
  const greetName = family.guardianName.trim().split(" ")[0] || students[0]?.firstName || "";

  const paragraphs: (string | null)[] = (() => {
    switch (kind) {
      case "setup":
        return [
          free
            ? `Welcome to Ilm-Ul-Quran USA! The first month of classes is free. After that, tuition for ${kids} will be collected automatically each month, so there is nothing to remember and nothing to transfer.`
            : `Starting this month, tuition for ${kids} will be collected automatically each month, so there is nothing to remember and nothing to transfer.`,
          [`Monthly tuition: ${amount}`, free ? "First month: free" : null, firstLine].filter(Boolean).join("\n"),
          coveredLine,
          `Please add a US bank account or card once, using your family's private link:\n${link}`,
          "You can pay from your US bank account (recommended) or with a card.",
          firstCharge ? `Nothing is charged before ${dayText(firstCharge)}.${zelleEnd ? `\nFrom ${dayText(zelleEnd)}, tuition can no longer be sent by Zelle.` : ""}` : null,
          "If paying online is difficult, or the fee is a burden right now, please let us know. No child's place is ever affected by cost.",
        ];
      case "account":
        return [
          `Here is your family's private billing page for ${kids}:\n${link}`,
          "On this page you can see every payment, download receipts, and change your bank account or card at any time.",
          [`Monthly tuition: ${amount}`, billing.nextChargeOn && !allCovered ? `Next payment: ${dayText(billing.nextChargeOn)}` : null].filter(Boolean).join("\n"),
          coveredLine,
        ];
      case "problem":
        return [
          `We wanted to let you know that the tuition payment of ${usd(billing.monthlyCents)} for ${kids} did not go through.`,
          billing.status === "past_due"
            ? `We will try again automatically. You can also pay now, or switch to a different bank account or card, here:\n${link}`
            : `You can pay it, or switch to a different bank account or card, on your private billing page:\n${link}`,
          failedLine,
          "If paying is difficult right now, or the fee is a burden, please reply and we will sort it out together. No child's place is ever affected by cost.",
        ];
      case "stopped":
        return [
          `Monthly tuition billing for ${kids} has now stopped, and nothing more will be charged.`,
          `You can still see your past payments and receipts here:\n${link}`,
          "If you would like to restart classes, or if this was a mistake, please contact us.",
        ];
    }
  })();

  return [`Assalamu alaikum${greetName ? ` ${greetName}` : ""},`, ...paragraphs.filter((x): x is string => Boolean(x)), contactBlock(), "Jazakum Allahu khayran,\nIlm-Ul-Quran USA"].join("\n\n");
}

/** wa.me link with the message filled in; the admin presses send in WhatsApp themselves. Null without a usable number. */
export function whatsappHref(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * Live P7f: a number of exactly 10 digits without a "+" is a US or Canadian number missing its country code, and
 * wa.me would read its area code as one. The card warns before the admin opens WhatsApp.
 */
export function whatsappWarning(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 && !phone.trim().startsWith("+") ? "This number has 10 digits and no country code. For the US or Canada, add +1 in front before opening WhatsApp." : null;
}

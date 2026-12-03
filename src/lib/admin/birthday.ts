import type { AdminSnapshot, RegistrationRecord } from "../../data/contracts/admin.ts";
import { ageOn } from "./ops.ts";

/*
 * Today's birthdays on the overview (live IQU_Birthday, iqu-registration 3.7.22, read 3 Dec 2026; parity audit gap 15).
 * Enrolled monthly and Weekend students, not archived, born on today's date ("today" = the anchor day; born 29 Feb →
 * 28 Feb in a year without one). The wishes are version A (18 or older, to the student) or B (under 18, to the parent
 * or guardian), sent by hand from WhatsApp; nothing is sent automatically.
 *
 * The live text, with two changes the site's rules ask for (CLAUDE.md §4): "Quran" without an apostrophe, and a fuller
 * citation for the hadith than the live "(al-Hakim)". The wording waits for the owner's approval (audit: Needs owner).
 */

export const ADULT_AGE = 18;

/** The "five before five" hadith and its citation, also shown as its own block on the page. */
export const FIVE_BEFORE_FIVE =
  "Take advantage of five before five: your youth before your old age, your health before your sickness, your wealth before your poverty, your free time before your busyness, and your life before your death.";
export const FIVE_BEFORE_FIVE_SOURCE = "al-Hakim, al-Mustadrak, from Ibn Abbas";

const hadith = `The Prophet ﷺ said: "${FIVE_BEFORE_FIVE}" (${FIVE_BEFORE_FIVE_SOURCE})`;

/** Version A (the student is 18 or older) or B (under 18, to the parent or guardian). */
export function birthdayMessage(firstName: string, age: number): { version: "A" | "B"; text: string } {
  const first = firstName.trim();
  if (age >= ADULT_AGE) {
    return {
      version: "A",
      text: [
        `Assalamu Alaikum wa Rahmatullahi wa Barakatuh, ${first}!`,
        "Today Allah ﷻ has completed another year of your life. Every year that passes is a gift, and a reminder that we are one step closer to meeting Him.",
        hadith,
        "May Allah fill the years ahead with barakah, keep your heart attached to the Quran, and grant you a good ending. Ameen.",
        "With du'as,\nIlm-Ul-Quran USA",
      ].join("\n\n"),
    };
  }
  return {
    version: "B",
    text: [
      "Assalamu Alaikum wa Rahmatullahi wa Barakatuh!",
      `Today ${first} completes ${age} years, alhamdulillah. Each year is a gift from Allah ﷻ, and a reminder that our time in this world is passing.`,
      hadith,
      `May Allah make ${first} among the people of the Quran, bless the years ahead, and make ${first} a coolness of your eyes. Ameen.`,
      "With du'as,\nIlm-Ul-Quran USA",
    ].join("\n\n"),
  };
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Born on this day: 29 Feb counts on 28 Feb in a year without one. */
export function isBirthday(dob: string, today: string): boolean {
  const md = dob.slice(5);
  if (md === today.slice(5)) return true;
  return md === "02-29" && today.slice(5) === "02-28" && !isLeap(Number(today.slice(0, 4)));
}

export type BirthdayRow = {
  reference: string;
  name: string;
  age: number;
  /** Who the wishes go to: the student (A) or the parent or guardian (B). */
  to: "student" | "guardian";
  guardian: string | null;
  whatsapp: string;
  version: "A" | "B";
  message: string;
  /** wa.me with the message, or null without a number (the button is then disabled). */
  href: string | null;
};

const ACTIVE = new Set(["enrolled", "confirmed", "paid"]);

export function todaysBirthdays(s: AdminSnapshot): BirthdayRow[] {
  return s.registrations
    .filter((r) => !r.archived && !r.leftAt && (r.program === "monthly" || r.program === "weekend_new" || r.program === "weekend_existing") && ACTIVE.has(r.status) && r.dob && isBirthday(r.dob, s.anchor))
    .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
    .map((r) => row(r, s.anchor));
}

function row(r: RegistrationRecord, today: string): BirthdayRow {
  const age = ageOn(r.dob!, today) ?? r.age ?? 0;
  const { version, text } = birthdayMessage(r.firstName, age);
  const digits = r.whatsapp.replace(/\D/g, "");
  return {
    reference: r.reference,
    name: `${r.firstName} ${r.lastName}`,
    age,
    to: version === "A" ? "student" : "guardian",
    guardian: r.guardianName,
    whatsapp: r.whatsapp,
    version,
    message: text,
    href: digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null,
  };
}

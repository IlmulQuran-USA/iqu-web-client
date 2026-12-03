import { courseById } from "../../content/pricing.ts";
import { homeHero } from "../../content/home-hero.ts";
import { couponCode, rand6 } from "../../lib/admin/coupons.ts";
import { ABSENCES_IN_A_ROW, absencesInARow } from "../../lib/family/view.ts";
import type { FamilyProfile, WeekConfirmation } from "../contracts/family.ts";
import type {
  AdminSnapshot,
  AuditEntry,
  Coupon,
  Donation,
  FamilyAdmin,
  Feedback,
  Flag,
  LedgerRow,
  Payout,
  RegistrationRecord,
  ReviewReason,
  TeacherApplication,
  Thread,
  WaitlistEntry,
} from "../contracts/admin.ts";
import { addDays, ANCHOR_ZONE, type Dataset } from "./build.ts";
import { BOYS, GIRLS, SURNAMES } from "./cast.ts";
import { hash, int, pick, rng } from "./seed.ts";

/*
 * The admin's data set (portal Batch 2), built from the base data set with
 * the same seed: every registration as the admin sees it (the 50-odd
 * fields), billing extras, coupons, the Zakat/Special ledger, donations
 * (the Zeffy shape), payouts, the waitlist, teacher applications, feedback,
 * parents' messages, flags and a starting audit trail. Invented, realistic,
 * deterministic; no real person, no real number from the live site.
 * Phone numbers use the 555-01xx range reserved for fiction.
 */

const monthName = (ym: string) => `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const at = (ymd: string, hhmm = "15:00") => `${ymd}T${hhmm}:00.000Z`;
const phone = (seed: string) => `+1 (${pick(rng(hash(seed)), ["214", "312", "404", "416", "713", "206"])}) 555-01${String(hash(seed) % 100).padStart(2, "0")}`;
const LEVELS_BY_COURSE: Record<string, string> = {
  "noorani-qaidah": "Cannot read Arabic letters yet",
  "quran-nazirah": "Reading the Qaidah",
  "quran-hifz": "Memorizing the Quran",
  "tarjumatul-quran": "Reading the Quran",
  "islamic-studies": "Reading the Quran",
  "quranic-arabic-level-1": "Reading the Quran",
};
/** The Quran level the enrollment form recorded for a monthly course (the same in the admin record and the teacher's view). */
export const levelFor = (courseId: string | null): string | null => (courseId ? (LEVELS_BY_COURSE[courseId] ?? null) : null);
const ORIGINS = ["Bangladesh", "Pakistan", "India", "Egypt", "Somalia", "United States", "Canada", "Syria"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The sample Zoom pool, and the account a linked teacher's classes run on. */
const ZOOM_POOL = ["classroom-1", "classroom-2", "classroom-3", "classroom-4"];
const zoomAccountOf = (t: { id: string; zoomLinked: boolean } | undefined) => (t?.zoomLinked ? ZOOM_POOL[hash(t.id) % 3] : null);


export function buildAdmin(d: Dataset, now: Date): AdminSnapshot {
  const anchor = d.anchor;
  const studentById = new Map(d.students.map((s) => [s.id, s]));
  const familyById = new Map(d.families.map((f) => [f.id, f]));
  const billingByFamily = new Map(d.billing.map((b) => [b.familyId, b]));

  /* ── Registrations ─────────────────────────────────────────────────── */
  const registrations: RegistrationRecord[] = d.registrations.map((r, i) => {
    const s = r.studentId ? studentById.get(r.studentId) : undefined;
    const f = s ? familyById.get(s.familyId) : undefined;
    const rnd = rng(hash(r.reference));
    const line = s ? billingByFamily.get(s.familyId)?.lines.find((l) => l.studentId === s.id) : undefined;
    const age = s?.age ?? int(rnd, 6, 14);
    const born = `${Number(anchor.slice(0, 4)) - age - (rnd() < 0.5 ? 1 : 0)}-${String(int(rnd, 1, 12)).padStart(2, "0")}-${String(int(rnd, 1, 28)).padStart(2, "0")}`;
    const reasons: ReviewReason[] = r.openReviewReasons.map((reason, k) => ({
      id: `${r.reference}-rr${k}`,
      reason: reason as ReviewReason["reason"],
      detail: reason === "location" ? pick(rnd, ["phone", "ip", "residence"]) : null,
      openedAt: r.createdAt,
      resolvedAt: null,
      resolvedBy: null,
      note: null,
    }));
    // A few settled cases keep their resolved reasons (history), as the live records do.
    if (s && i % 9 === 4) {
      reasons.push({ id: `${r.reference}-rr9`, reason: "sibling", detail: null, openedAt: r.createdAt, resolvedAt: r.createdAt.replace("T", "T").slice(0, 11) + "18:00:00.000Z", resolvedBy: "Team member", note: "Added to the family's billing with the older brother." });
    }
    const summer = r.program.startsWith("summer");
    const weekend = r.program.startsWith("weekend");
    // A legacy import without a course (never one of the preview accounts' own students).
    const courseMissing = r.createdVia === "import" && i % 4 === 1 && !["s-yusuf", "s-maryam", "s-farhana"].includes(r.studentId ?? "");
    const help = line?.help ?? null;
    const record: RegistrationRecord = {
      reference: r.reference,
      studentId: r.studentId,
      familyId: s?.familyId ?? null,
      program: r.program,
      status: r.status,
      createdVia: r.createdVia,
      createdAt: r.createdAt,
      firstName: s?.firstName ?? r.studentName.split(" ")[0],
      lastName: s?.lastName ?? r.studentName.split(" ").slice(1).join(" "),
      dob: born,
      age,
      guardianName: s?.adult ? null : (f?.guardianName ?? `${pick(rnd, ["Sadia", "Tariq", "Rabia", "Faisal"])} ${r.studentName.split(" ").slice(-1)[0]}`),
      email: f?.email ?? `${r.studentName.toLowerCase().replace(/[^a-z]+/g, ".")}${i}@example.com`,
      whatsapp: phone(r.reference),
      countryRes: f?.country === "CA" ? "Canada" : "United States",
      countryOrigin: pick(rnd, ORIGINS),
      ipCountry: f?.country ?? "US",
      languages: pick(rnd, [["English"], ["English", "Bengali"], ["English", "Urdu"], ["English", "Arabic"]]),
      quranLevel: r.courseId ? (LEVELS_BY_COURSE[r.courseId] ?? null) : weekend || summer ? null : "Reading the Qaidah",
      teacherPref: s?.adult ? (pick(rnd, ["male", "female"]) as "male" | "female") : (pick(rnd, ["male", "female", "no_preference"]) as RegistrationRecord["teacherPref"]),
      courseId: courseMissing ? null : (s?.courseId ?? r.courseId),
      daysPerWeek: s?.daysPerWeek ?? (summer || weekend ? 2 : int(rnd, 2, 5)),
      preferredDays: (s ? [1, 2, 3, 4, 5].slice(0, s.daysPerWeek) : [1, 3, 5]).map((n) => WEEKDAY_NAMES[n]),
      window: summer ? null : { from: weekend ? "10:00" : "16:00", to: weekend ? "11:00" : "19:00", zone: f?.zone ?? ANCHOR_ZONE },
      sessionMinutes: s?.minutes ?? (summer ? null : 30),
      referral: pick(rnd, ["friend_family", "facebook", "whatsapp", "website", "youtube"]),
      consents: { terms: r.createdAt, timing: weekend ? r.createdAt : null, marketing: rnd() < 0.6 },
      existingStudent: r.createdVia === "public" ? (i % 13 === 0 ? null : false) : true,
      helpRequest: help ? { level: help.level, note: help.level === "full" ? "My husband lost his job this year." : null } : r.openReviewReasons.includes("help") ? { level: 50, note: null } : null,
      agreedFeeCents: help && line ? line.monthlyCents : null,
      agreedFeeFund: help ? help.fund : null,
      fundFrom: null,
      couponCode: null,
      reviewReasons: reasons,
      adminNote: r.createdVia === "import" ? "Imported from the 1 Dec 2026 student list." : "",
      archived: r.archived,
      leftAt: s?.status === "left" ? at(addDays(anchor, -12)) : null,
      summer: summer
        ? {
            admission: i % 5 === 3 ? "complimentary" : i % 5 === 4 ? "flexible" : "standard",
            feeCents: i % 5 === 3 ? 0 : i % 5 === 4 ? 2000 : 4000,
            paidCents: r.status === "paid" ? (i % 5 === 4 ? 2000 : 4000) : 0,
            method: r.status === "paid" ? "card" : null,
            paymentStatus: r.status === "paid" ? "paid" : r.status === "cancelled" ? "cancelled" : "unpaid",
          }
        : null,
      classSetup:
        s && s.teacherId && s.status === "active"
          ? { teacherId: s.teacherId, zoomUrl: `https://zoom.us/j/9${String(hash(s.id)).padStart(9, "0").slice(0, 9)}`, meetingId: `9${String(hash(s.id)).padStart(9, "0").slice(0, 9)}`, host: zoomAccountOf(d.teachers.find((t) => t.id === s.teacherId)), days: (s ? [1, 2, 3, 4, 5].slice(0, s.daysPerWeek) : []).map((n) => WEEKDAY_NAMES[n]), time: "16:15", zone: ANCHOR_ZONE }
          : null,
    };
    return record;
  });

  /* ── Coupons: one in each state, the live code format ─────────────── */
  const ymd = (back: number) => addDays(anchor, -back);
  const coupons: Coupon[] = [
    { occasion: "Ramadan 2027", short: "QAD", type: "percent" as const, value: 25, max: 50, used: 12, expires: addDays(anchor, 120), status: "active" as const, course: "qaidah" },
    { occasion: "Back to school", short: "ALL", type: "percent" as const, value: 10, max: 40, used: 40, expires: addDays(anchor, 30), status: "active" as const, course: "ALL" },
    { occasion: "Summer camp friends", short: "HFZ", type: "fixed" as const, value: 1000, max: 20, used: 6, expires: addDays(anchor, -20), status: "active" as const, course: "hifz" },
    { occasion: "Eid gift", short: "ISL", type: "percent" as const, value: 15, max: 30, used: 3, expires: addDays(anchor, 60), status: "disabled" as const, course: "islamic_studies" },
    { occasion: "Community event", short: "ALL", type: "fixed" as const, value: 500, max: 0, used: 9, expires: addDays(anchor, 200), status: "active" as const, course: "ALL" },
  ].map((c, k) => ({
    code: couponCode(c.course, ymd(40 + k * 11), c.type, c.value, rand6(Array.from({ length: 6 }, ((r) => () => Math.floor(r() * 1e6))(rng(hash(`coupon-${k}`)))))),
    occasion: c.occasion,
    description: "",
    courseKey: c.course,
    type: c.type,
    value: c.value,
    expiresOn: c.expires,
    maxUses: c.max,
    used: c.used,
    status: c.status,
    createdAt: at(ymd(40 + k * 11)),
  }));
  // Two enrollments used a coupon.
  registrations.filter((r) => r.program === "monthly" && r.courseId === "noorani-qaidah" && !r.agreedFeeCents).slice(0, 2).forEach((r) => (r.couponCode = coupons[0].code));

  /* ── The Zakat/Special ledger: one row per reduced month, never recalculated ── */
  const ledger: LedgerRow[] = [];
  for (const b of d.billing) {
    for (const l of b.lines) {
      if (!l.help || !l.help.fund) continue; // a reduction with no fund is not in the ledger (the warning)
      const reg = registrations.find((r) => r.studentId === l.studentId);
      const months = 2 + (hash(l.studentId) % 9);
      for (let back = 0; back < months; back++) {
        const [y, m] = anchor.split("-").map(Number);
        const month = new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 7);
        ledger.push({ month, reference: reg?.reference ?? "", studentName: reg ? `${reg.firstName} ${reg.lastName}` : "", kind: l.help.fund, reason: "agreed_fee", amountCents: l.fullCents - l.monthlyCents });
      }
    }
  }
  for (const r of registrations.filter((x) => x.couponCode)) {
    const full = r.courseId ? courseById(r.courseId) : null;
    if (!full) continue;
    ledger.push({ month: anchor.slice(0, 7), reference: r.reference, studentName: `${r.firstName} ${r.lastName}`, kind: "zakat", reason: "coupon", amountCents: 600 });
  }
  ledger.sort((a, b) => b.month.localeCompare(a.month) || a.reference.localeCompare(b.reference));

  /* ── Billing extras ───────────────────────────────────────────────── */
  const familyAdmin: FamilyAdmin[] = d.billing.map((b) => {
    const r = rng(hash(`fa-${b.familyId}`));
    const events = b.payments
      .slice()
      .sort((x, y) => y.on.localeCompare(x.on))
      .slice(0, 8)
      .map((p) => ({
        at: at(p.on, "13:05"),
        text:
          p.status === "paid"
            ? `Payment received for ${monthName(p.month)}: $${(p.amountCents / 100).toFixed(2)}`
            : p.status === "refunded"
              ? `Payment for ${monthName(p.month)} refunded`
              : `Payment for ${monthName(p.month)} failed (attempt ${p.attempts}): ${p.failureReason ?? ""}`.trim(),
      }));
    if (b.method) events.push({ at: at(addDays(anchor, -int(r, 60, 200)), "14:20"), text: `Payment method added: ${b.method.brand} ending ${b.method.last4}` });
    return {
      familyId: b.familyId,
      linkEmailedAt: ["link_sent", "free_month", "waiting_first_charge", "active"].includes(b.status) ? at(addDays(anchor, b.status === "link_sent" ? -int(r, 3, 9) : -int(r, 40, 200))) : null,
      linkWhatsappAt: b.status === "link_sent" && r() < 0.5 ? at(addDays(anchor, -int(r, 3, 9))) : null,
      linkOutdated: b.familyId === "f-20",
      alerts: b.status === "review" ? [{ id: `${b.familyId}-a1`, kind: "amount_mismatch", reviewed: false }] : [],
      events,
    };
  });

  /* ── Donations (the Zeffy shape; read only) ────────────────────────── */
  const campaigns = ["General donation", "Zakat fund", "Scholarship fund", "Ramadan 2026"];
  const donations: Donation[] = Array.from({ length: 40 }, (_, k) => {
    const r = rng(hash(`donation-${k}`));
    const girl = r() < 0.5;
    const first = girl ? pick(r, GIRLS) : pick(r, BOYS);
    const last = pick(r, SURNAMES);
    const amount = pick(r, [1000, 2500, 5000, 5000, 10000, 2000, 25000, 1500, 7500]);
    const status: Donation["status"] = k === 7 ? "refunded" : k === 15 ? "partial" : k === 22 ? "disputed" : k === 30 ? "pending" : "succeeded";
    return {
      id: `don-${String(k + 1).padStart(3, "0")}`,
      at: at(addDays(anchor, -int(r, 1, 360)), `${String(int(r, 12, 23)).padStart(2, "0")}:${String(int(r, 10, 59))}`),
      donor: `${first} ${last}`,
      email: `${first}.${last}${k}`.toLowerCase() + "@example.com",
      org: k % 13 === 0 ? `${last} Family Foundation` : null,
      tribute: k % 11 === 0 ? "In memory of a beloved grandmother" : null,
      amountCents: amount,
      refundedCents: status === "refunded" ? amount : status === "partial" ? Math.round(amount / 2) : 0,
      campaign: pick(r, campaigns),
      method: pick(r, ["card", "card", "ach", "apple_pay", "google_pay"] as const),
      recurring: (k % 4 === 0 ? "monthly" : k % 17 === 0 ? "yearly" : null) as Donation["recurring"],
      status,
      receiptUrl: "",
    };
  }).sort((a, b) => b.at.localeCompare(a.at));

  /* ── Payouts ───────────────────────────────────────────────────────── */
  const paid = d.billing.flatMap((b) => b.payments.filter((p) => p.status === "paid").map((p) => ({ b, p })));
  const payouts: Payout[] = Array.from({ length: 6 }, (_, k) => {
    const arrival = addDays(anchor, -3 - k * 15);
    const lines = paid
      .filter(({ p }) => p.on <= arrival && p.on > addDays(arrival, -15))
      .map(({ b, p }) => {
        const fam = familyById.get(b.familyId);
        const fee = Math.round(p.amountCents * 0.029 + 30);
        return { family: fam?.guardianName ?? null, students: b.lines.map((l) => studentById.get(l.studentId)?.firstName ?? "").join(", "), type: "tuition", grossCents: p.amountCents, feeCents: fee, refundCents: 0 } as Payout["lines"][number];
      });
    if (k === 1) lines.push({ family: null, students: "", type: "refund", grossCents: 0, feeCents: 0, refundCents: 3500 });
    // A payment from a Stripe customer with no IQU family (live: the "Not in IQU" chip). Sample id.
    if (k === 2) lines.push({ family: null, customer: "cus_sample_outside", students: "", type: "other", grossCents: 5000, feeCents: 175, refundCents: 0 });
    const amount = lines.reduce((s, l) => s + l.grossCents - l.feeCents - l.refundCents, 0);
    return { id: `po_sample_${String(k + 1).padStart(3, "0")}`, arrival, amountCents: amount, status: k === 0 ? "in_transit" : "paid", bank: "Chase ending 1234", lines };
  });

  /* ── Waitlist, applications, feedback ──────────────────────────────── */
  const waitlist: WaitlistEntry[] = [
    ["GB", "United Kingdom", "monthly"],
    ["AU", "Australia", "monthly"],
    ["AE", "United Arab Emirates", "summer"],
    ["PK", "Pakistan", "monthly"],
    ["MY", "Malaysia", "weekend"],
  ].map(([code, name, program], k) => ({
    id: `wl-${k + 1}`,
    name: `${pick(rng(hash(`wl${k}`)), ["Sadia", "Omar", "Hiba", "Yahya", "Nadia"])} ${pick(rng(hash(`wls${k}`)), SURNAMES)}`,
    email: `waitlist${k + 1}@example.com`,
    country: code,
    countryName: name,
    program: program as WaitlistEntry["program"],
    source: "enrollment form",
    joinedAt: at(addDays(anchor, -int(rng(hash(`wlj${k}`)), 3, 90))),
  }));

  const applications: TeacherApplication[] = [
    ["Hafez Abdur Rahim", "male", ["Quran Hifz", "Quran Nazirah"], ["English", "Bengali"], "8 years teaching Hifz in a madrasa", "new"],
    ["Hafezah Tahmina Begum", "female", ["Noorani Qaidah"], ["Bengali", "English"], "4 years teaching children online", "new"],
    ["Mawlana Shafiul Alam", "male", ["Islamic Studies", "Tarjumatul Quran"], ["English", "Urdu"], "Graduate of a Dawrah program; 6 years teaching", "contacted"],
    ["Hafezah Nusrat Jahan", "female", ["Quran Nazirah", "Islamic Studies"], ["English"], "3 years teaching sisters' classes", "closed"],
  ].map(([name, gender, courses, languages, experience, status], k) => ({
    id: `app-${k + 1}`,
    name: name as string,
    email: `applicant${k + 1}@example.com`,
    whatsapp: `+880 1700-0000${k}${k}`,
    country: "Bangladesh",
    gender: gender as "male" | "female",
    courses: courses as string[],
    languages: languages as string[],
    experience: experience as string,
    submittedAt: at(addDays(anchor, -(k * 6 + 2))),
    status: status as TeacherApplication["status"],
  }));

  const feedback: Feedback[] = [
    ["student", "Farhana Karim", "The Tarjuma lessons are clear. Could we have a short summary sheet after each surah?", null],
    ["student", "Zayd Ahmed", "My internet dropped twice this week. Is there a way to rejoin faster?", "screenshot.png"],
    ["teacher", "Hafezah Rumana Akter", "Maryam is ready for Nazirah next month, in sha Allah.", null],
    ["teacher", "Mufti Tariq Hasan", "Please move one of my Tuesday students to Wednesday; I have a clash.", null],
    ["student", "Hana Qureshi", "JazakAllah khair for the patient teacher.", null],
    ["teacher", "Hafez Saiful Alam", "Two students joined late three times this week.", "attendance-notes.pdf"],
  ].map(([from, name, text, attachment], k) => ({
    id: `fb-${k + 1}`,
    from: from as "student" | "teacher",
    name: name as string,
    at: at(addDays(anchor, -(k * 3 + 1)), "17:40"),
    text: text as string,
    attachment: attachment as string | null,
    note: "",
  }));

  /* ── Parents' messages (owner answer 7: they go to the admin) ──────── */
  const threads: Thread[] = [
    {
      id: "th-1",
      familyId: "f-siddiqui",
      subject: "Yusuf's make-up class",
      messages: [
        { id: "m1", from: "parent", name: "Amina Siddiqui", at: at(addDays(anchor, -6), "23:10"), text: "As-salamu alaykum. Yusuf's teacher did not come on Friday. Can we have a make-up class?" },
        { id: "m2", from: "admin", name: "Preview Admin", at: at(addDays(anchor, -5), "14:02"), text: "Wa alaykum as-salam. We are sorry. A make-up class is booked for Saturday at 11 AM CT." },
      ],
      readUpTo: "m2",
    },
    {
      id: "th-4",
      familyId: "f-siddiqui",
      subject: "Maryam: classes over the winter break",
      messages: [
        { id: "m1", from: "parent", name: "Amina Siddiqui", at: at(addDays(anchor, -12), "01:40"), text: "As-salamu alaykum. We travel for two weeks in late December. Can Maryam pause her classes, and will her scholarship stay the same?" },
        { id: "m2", from: "admin", name: "Preview Admin", at: at(addDays(anchor, -11), "15:20"), text: "Wa alaykum as-salam, Amina. Yes: tell us the dates and we will pause her classes. Her scholarship stays exactly as it is." },
      ],
      readUpTo: "m2",
    },
    // The student account (Batch 4): an adult learner writes to the team herself.
    {
      id: "th-5",
      familyId: "f-karim",
      subject: "A word list for Al-Baqarah",
      messages: [
        {
          id: "m1",
          from: "parent",
          name: "Farhana Karim",
          at: at(addDays(anchor, -9), "00:15"),
          text: "As-salamu alaykum. Is there a list of the new words for Al-Baqarah 2:1–39 I could revise from? I attached the notes I made so far.",
          attachment: { name: "baqarah-words.pdf", size: 184_320, type: "application/pdf" },
        },
        { id: "m2", from: "admin", name: "Preview Admin", at: at(addDays(anchor, -8), "14:40"), text: "Wa alaykum as-salam, Farhana. Your teacher will bring a word list to your next class, in sha Allah. Your notes are a good start." },
      ],
      readUpTo: "m2",
    },
    {
      id: "th-2",
      familyId: "f-02",
      subject: "Changing class days",
      messages: [{ id: "m1", from: "parent", name: "Tariq Hossain", at: at(addDays(anchor, -1), "02:30"), text: "Could Ibrahim move from Tuesday to Wednesday from next week?" }],
      readUpTo: null,
    },
    {
      id: "th-3",
      familyId: "f-05",
      subject: "Thank you",
      messages: [{ id: "m1", from: "parent", name: "Saba Mirza", at: at(addDays(anchor, -2), "19:45"), text: "JazakAllah khair for the scholarship. The children love their classes." }],
      readUpTo: null,
    },
  ];

  /* ── Flags: only what needs a human decision ───────────────────────── */
  const flags: Flag[] = [];
  const recent = d.sessions.filter((s) => s.state === "ended" && s.startsAt >= at(addDays(anchor, -10), "00:00"));
  for (const s of recent) {
    const st = studentById.get(s.studentId);
    const teacher = d.teachers.find((t) => t.id === s.teacherId);
    const who = `${teacher?.name ?? ""} · ${st ? `${st.firstName} ${st.lastName}` : ""}`;
    if (s.status === "teacher-no-show") flags.push({ id: `fl-${s.id}`, kind: "no_show", title: "Teacher no-show", who, at: s.startsAt, action: "Review", resolved: s.studentId === "s-yusuf" });
    if (s.status === "class-not-held") flags.push({ id: `fl-${s.id}`, kind: "not_held", title: "Class not held", who, at: s.startsAt, action: "Review", resolved: false });
  }
  // Absences in a row: the same rule the parent sees in "Needs your attention" (src/lib/family/view.ts).
  for (const st of d.students) {
    const mine = d.sessions.filter((s) => s.studentId === st.id);
    const run = absencesInARow(mine);
    if (run >= ABSENCES_IN_A_ROW) {
      const last = mine.filter((s) => s.status === "student-absent").at(-1)!;
      flags.push({ id: `fl-abs-${st.id}`, kind: "absences", title: `${run} absences in a row`, who: `${st.firstName} ${st.lastName}`, at: last.startsAt, action: "Call parent", resolved: false });
    }
  }
  if (!flags.some((f) => f.kind === "absences")) {
    const st = d.students.find((s) => s.status === "active" && s.teacherId && s.program === "monthly" && s.familyId !== "f-siddiqui" && s.familyId !== "f-karim")!;
    flags.push({ id: `fl-abs-${st.id}`, kind: "absences", title: "3 absences in a row", who: `${st.firstName} ${st.lastName}`, at: at(addDays(anchor, -1), "22:00"), action: "Call parent", resolved: false });
  }
  flags.push(
    { id: "fl-problem-1", kind: "problem", title: "Parent reported a problem", who: "Saba Mirza · Tuesday class", at: at(addDays(anchor, -3), "23:30"), action: "Open", resolved: false },
    { id: "fl-licence-1", kind: "licence", title: "Licence conflict", who: "classroom-1 · 2 classes at 5:00 PM CT", at: at(addDays(anchor, 1), "23:00"), action: "Reschedule", resolved: false },
  );
  flags.sort((a, b) => b.at.localeCompare(a.at));

  /* ── A starting audit trail ────────────────────────────────────────── */
  const audit: AuditEntry[] = [
    ["Team member", ["admin"], "status", "registration", registrations[3]?.reference ?? "", null, null, "pending", "enrolled"],
    ["Preview Admin", ["admin", "billing_admin"], "agreed_fee", "registration", "IQU-9001", 7000, "Family asked for help with fees; Zakat approved", "$100.00", "$70.00 (Zakat)"],
    ["Preview Admin", ["admin", "billing_admin"], "send_link", "family", "f-12", null, null, null, "email"],
    ["Team member", ["admin"], "coupon_create", "coupon", coupons[0].code, null, null, null, "25% · Ramadan 2027"],
  ].map(([actor, roles, action, entity, entityId, amount, reason, before, after], k) => ({
    id: `au-seed-${k + 1}`,
    at: at(addDays(anchor, -(k * 4 + 3)), "15:20"),
    actor: actor as string,
    actorRoles: roles as AuditEntry["actorRoles"],
    action: action as string,
    entity: entity as string,
    entityId: entityId as string,
    amountCents: amount as number | null,
    reason: reason as string | null,
    before: before as string | null,
    after: after as string | null,
  }));

  /* ── Families' own profiles and weekly confirmations (portal Batch 3) ── */
  const profiles: FamilyProfile[] = d.families.map((f) => {
    const reg = registrations.find((r) => r.familyId === f.id);
    const on = { email: true, inApp: true };
    return { familyId: f.id, guardianName: f.guardianName, email: f.email, phone: reg?.whatsapp ?? "", zone: f.zone, notify: { class_change: { ...on }, missed_class: { ...on }, payment: { ...on }, report: { email: false, inApp: true }, message: { ...on } } };
  });
  // Last week (Monday to Sunday, CT) and the week before, per family with classes in them. Amina's last week waits for an answer.
  const dow = (new Date(`${anchor}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const confirmations: WeekConfirmation[] = [];
  for (const back of [1, 2]) {
    const from = addDays(anchor, -dow - 7 * back);
    const to = addDays(from, 6);
    for (const f of d.families) {
      const kids = d.students.filter((x) => x.familyId === f.id && x.status === "active");
      const classes = kids
        .map((k) => {
          const mine = d.sessions.filter((x) => x.studentId === k.id && x.startsAt.slice(0, 10) >= from && x.startsAt.slice(0, 10) <= to && x.state === "ended");
          return {
            studentId: k.id,
            firstName: k.firstName,
            scheduled: mine.length,
            held: mine.filter((x) => x.status === "present" || x.status === "partial" || x.status === "technical-issue").length,
            classLength: k.minutes,
            sessions: mine.map((x) => ({ id: x.id, startsAt: x.startsAt, status: x.status })),
          };
        })
        .filter((c) => c.scheduled > 0);
      if (!classes.length) continue;
      const answered = back === 2 || (f.id !== "f-siddiqui" && hash(`wk-${f.id}`) % 3 !== 0);
      confirmations.push({ week: isoWeek(from), familyId: f.id, zone: f.zone, from, to, classes, answer: answered ? { at: at(addDays(to, 1), "20:15"), ok: hash(`wka-${f.id}`) % 9 !== 0, comment: null } : null });
    }
  }

  return {
    now: now.toISOString(),
    anchor,
    registrations,
    families: d.families,
    students: d.students,
    teachers: d.teachers.map((t) => ({ ...t, zoomAccount: zoomAccountOf(t) })),
    // The pool (sample): three licensed classroom accounts and one basic; none connected until the Zoom API is.
    zoomAccounts: ZOOM_POOL.map((id) => ({ id, licensed: id !== "classroom-4", connected: false })),
    billing: d.billing,
    familyAdmin,
    coupons,
    ledger,
    donations,
    payouts,
    waitlist,
    applications,
    feedback,
    threads,
    flags,
    audit,
    settings: {
      countryCheck: "monitor",
      freePaymentStep: true,
      summerFeeCents: 4000,
      summerSupportedCents: 3000,
      billingDay: 1,
      receiptsBy: "iqu",
      zelleEndDate: "2026-11-30",
      thresholds: { ...d.thresholds },
      homeHero: { concept: "B", headline: homeHero.headline, subhead: homeHero.subhead },
      lastDonationSync: at(anchor, "12:00"),
    },
    sessions: d.sessions,
    profiles,
    // Amina has read the team's earlier replies; a reply sent in this session shows as new.
    noticesRead: { "f-siddiqui": ["n-msg-th-1-m2", "n-msg-th-4-m2"] },
    confirmations,
    homework: [],
  };
}

/** "2026-W48" for the ISO week a YYYY-MM-DD day falls in. */
export function isoWeek(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3); // the Thursday of this week decides the year
  const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}


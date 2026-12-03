import type { ClassSession } from "../contracts/schedule.ts";
import type { Homework, MonthlyReport, ProgressRepo, ProgressTrack, Remark, StudentProgress, TajweedRating, TajweedSkill } from "../contracts/progress.ts";
import type { Student, Teacher } from "../contracts/people.ts";
import { addDays, type Dataset } from "./build.ts";
import { hash, pick, rng } from "./seed.ts";

/*
 * Mock progress (portal Batch 3). SOURCE PENDING: the owner has not decided
 * where progress comes from (teachers' /classformat posts, the per-teacher
 * Sheets, or admin entry; plan §0 "New open question"), so this is invented,
 * deterministic and read only through ProgressRepo. Yusuf memorises from the
 * end of the Quran (seven juz done, 30 down to 24) and is in Juz 23; Maryam
 * is near the end of the Noorani Qaidah. Every reference is a real range.
 */

const HIFZ = {
  juzDone: [30, 29, 28, 27, 26, 25, 24],
  tracks: [
    { label: "Sabaq", current: "Juz 23 · As-Saffat 37:75–90", percent: 45, note: "New lesson, five ayat a day." },
    { label: "Sabqi", current: "As-Saffat 37:1–74", percent: null, note: "Recent lessons, revised daily." },
    { label: "Manzil", current: "Juz 26 and Juz 27", percent: null, note: "Older juz, one each week in turn." },
  ] satisfies ProgressTrack[],
};

const NAZIRAH: ProgressTrack[][] = [
  [{ label: "Reading", current: "Al-Baqarah 2:142–152", percent: 38, note: "Reading with the rules of Madd." }, { label: "Revision", current: "Al-Baqarah 2:120–141", percent: null, note: null }],
  [{ label: "Reading", current: "Al-Imran 3:1–20", percent: 52, note: "Fluent, with small pauses." }, { label: "Revision", current: "Al-Baqarah 2:255–286", percent: null, note: null }],
];

const QAIDAH = [
  { label: "Lesson", current: "Lesson 16 of 17 · Reading whole words", percent: 92, note: "Ready for Nazirah soon, in sha Allah." },
  { label: "Lesson", current: "Lesson 9 of 17 · Tanween", percent: 50, note: "Steady progress with the double vowels." },
  { label: "Lesson", current: "Lesson 4 of 17 · Harakat", percent: 22, note: "Learning Fatha, Kasra and Damma." },
];

/**
 * The Tajweed rubric (spec §7D.3; parity audit W-STU-04.4, 3 Dec 2026): the wireframe's three skills, rated by the
 * teacher, for the Quran-reading courses only. Sample data, like the rest of this file.
 */
const READING_COURSES = new Set(["noorani-qaidah", "quran-nazirah", "quran-hifz"]);
const TAJWEED_SKILLS = ["Makharij (where each letter is pronounced)", "Ghunnah (the nasal sound)", "Madd (lengthening)"];
const RATINGS: TajweedRating[] = ["learning", "improving", "strong"];

function tajweedFor(s: Student): TajweedSkill[] | null {
  if (!s.courseId || !READING_COURSES.has(s.courseId)) return null;
  if (s.id === "s-yusuf")
    return [
      { skill: TAJWEED_SKILLS[0], rating: "strong", note: null },
      { skill: TAJWEED_SKILLS[1], rating: "improving", note: "Hold it for its full length." },
      { skill: TAJWEED_SKILLS[2], rating: "strong", note: null },
    ];
  if (s.id === "s-maryam")
    return [
      { skill: TAJWEED_SKILLS[0], rating: "improving", note: "The throat letters are clear now." },
      { skill: TAJWEED_SKILLS[1], rating: "learning", note: null },
      { skill: TAJWEED_SKILLS[2], rating: "learning", note: null },
    ];
  const r = rng(hash(`tajweed-${s.id}`));
  return TAJWEED_SKILLS.map((skill) => ({ skill, rating: pick(r, RATINGS), note: null }));
}

function tracksFor(s: Student): { tracks: ProgressTrack[]; juzDone: number[] | null } {
  const r = rng(hash(`progress-${s.id}`));
  if (s.id === "s-yusuf") return { tracks: HIFZ.tracks, juzDone: HIFZ.juzDone };
  if (s.id === "s-maryam") return { tracks: [QAIDAH[0]], juzDone: null };
  switch (s.courseId) {
    case "quran-hifz":
      return { tracks: [{ label: "Sabaq", current: "Juz 29 · Al-Mulk 67:13–18", percent: 30, note: null }, { label: "Sabqi", current: "Al-Mulk 67:1–12", percent: null, note: null }, { label: "Manzil", current: "Juz 30: An-Naba to Al-Inshiqaq", percent: null, note: null }], juzDone: [] };
    case "quran-nazirah":
      return { tracks: pick(r, NAZIRAH), juzDone: null };
    case "noorani-qaidah":
      return { tracks: [pick(r, QAIDAH)], juzDone: null };
    case "tarjumatul-quran":
      return { tracks: [{ label: "Translation", current: "Al-Baqarah 2:21–39", percent: 12, note: "Word-by-word meaning, then the whole ayah." }, { label: "Vocabulary", current: "120 of 300 frequent words", percent: 40, note: null }], juzDone: null };
    case "quranic-arabic-level-1":
      return { tracks: [{ label: "Lesson", current: "Unit 6 · The nominal sentence", percent: 35, note: null }], juzDone: null };
    case "islamic-studies":
      return { tracks: [{ label: "Unit", current: "Unit 3 · Wudu and Salah", percent: 40, note: null }], juzDone: null };
    default:
      return { tracks: [{ label: "Weekend curriculum", current: "Unit 2 · Stories of the Prophets", percent: 30, note: null }], juzDone: null };
  }
}

const REMARKS: Record<string, string[]> = {
  "s-yusuf": [
    "Yusuf recited today’s Sabaq with only one small mistake. Please listen to As-Saffat 37:75–90 once at home before the next class.",
    "Good Sabqi today. His Ghunnah is improving; he should hold it for its full length.",
    "Manzil of Juz 26 was strong, alhamdulillah. A little rushed at the start of class.",
  ],
  "s-maryam": [
    "Maryam read every word of today’s lesson clearly, mashaAllah. Ten minutes of practice at home keeps it fresh.",
    "She is joining letters confidently now. We will start the last lesson next week, in sha Allah.",
    "A quiet start today, but she finished the page well.",
  ],
  "s-farhana": [
    "Farhana explained the meaning of Al-Baqarah 2:21–25 in her own words today, mashaAllah. Next class we look at the parable of the rain in 2:19–20 again before moving on.",
    "Good work on the vocabulary list: 15 new words learnt this week. Revise the root ع ب د (to worship) with its three forms.",
    "A thoughtful question today about 2:26. We will come back to it once we finish 2:39, in sha Allah.",
  ],
};
const GENERIC_REMARKS = ["Good effort today, with clear pronunciation.", "Please revise the last lesson once at home.", "Steady progress this week, mashaAllah."];

/** Held for the student: every ended class except those the student could not attend through no fault of theirs. */
const held = (s: ClassSession) => s.state === "ended" && s.status !== "class-not-held" && s.status !== "teacher-no-show";
const attended = (s: ClassSession) => s.status === "present" || s.status === "partial" || s.status === "technical-issue";

export function buildProgress(d: Dataset, studentId: string): StudentProgress | null {
  const s = d.students.find((x) => x.id === studentId);
  if (!s) return null;
  const teacher: Teacher | undefined = d.teachers.find((t) => t.id === s.teacherId);
  const teacherName = teacher?.name ?? "Your teacher";
  const { tracks, juzDone } = tracksFor(s);
  const mine = d.sessions.filter((x) => x.studentId === s.id);
  const ended = mine.filter((x) => x.state === "ended" && x.status === "present");
  const texts = REMARKS[s.id] ?? GENERIC_REMARKS;
  const remarks: Remark[] = texts.map((text, i) => {
    const when = ended.at(-1 - i * 2);
    return { id: `rm-${s.id}-${i}`, at: when ? new Date(new Date(when.startsAt).getTime() + when.minutes * 60_000).toISOString() : `${addDays(d.anchor, -1 - i * 3)}T23:00:00.000Z`, teacher: teacherName, text };
  });

  const next = mine.find((x) => x.state === "upcoming");
  const dueOn = next ? next.startsAt.slice(0, 10) : addDays(d.anchor, 2);
  const homework: Homework[] =
    s.id === "s-yusuf"
      ? [
          { id: `hw-${s.id}-1`, title: "Listen to the new Sabaq", detail: "Listen to As-Saffat 37:75–90 three times with a reciter of your choice, then read it once aloud to a parent.", due: dueOn, status: "due", feedback: null },
          { id: `hw-${s.id}-2`, title: "Revise Juz 26", detail: "Read Juz 26 aloud in two sittings this week.", due: addDays(d.anchor, -4), status: "reviewed", feedback: "Well done. Two small mistakes in Al-Ahqaf 46:15; we corrected them in class." },
        ]
      : s.id === "s-maryam"
        ? [
            { id: `hw-${s.id}-1`, title: "Practise Lesson 16", detail: "Read the first page of Lesson 16 aloud once a day.", due: dueOn, status: "due", feedback: null },
            { id: `hw-${s.id}-2`, title: "Letters that join", detail: "Point to five letters that do not join to the next letter.", due: addDays(d.anchor, -5), status: "submitted", feedback: null },
          ]
        : s.id === "s-farhana"
          ? [
              { id: `hw-${s.id}-1`, title: "Meaning of Al-Baqarah 2:26–29", detail: "Write the meaning of each ayah in one or two sentences of your own, and list the new words you met. You can also record yourself reading the ayat.", due: dueOn, status: "due", feedback: null },
              { id: `hw-${s.id}-2`, title: "Twenty frequent words", detail: "Learn words 101–120 of the frequent-words list and write one ayah where each appears.", due: addDays(d.anchor, -3), status: "submitted", feedback: null },
              { id: `hw-${s.id}-3`, title: "Al-Baqarah 2:21–25 in your words", detail: "Summarise the call to worship in 2:21–22 and the challenge in 2:23–24.", due: addDays(d.anchor, -10), status: "reviewed", feedback: "Clear and careful, mashaAllah. In 2:23, “a surah like it” is a challenge to produce one surah, not the whole Quran; see my note in class." },
            ]
          : [];

  // Monthly reports for the last two whole months. The month inside the data window counts its real classes.
  const reports: MonthlyReport[] = [];
  const [y, m] = d.anchor.split("-").map(Number);
  for (const back of [1, 2]) {
    const month = new Date(Date.UTC(y, m - 1 - back, 1)).toISOString().slice(0, 7);
    const inMonth = mine.filter((x) => x.startsAt.slice(0, 7) === month);
    const windowStart = addDays(d.anchor, -35);
    const complete = `${month}-01` >= windowStart;
    const classes = complete ? inMonth.filter(held).length : s.daysPerWeek * 4;
    const came = complete ? inMonth.filter(attended).length : Math.max(0, classes - (hash(`${s.id}-${month}`) % 2));
    reports.push({
      id: `rp-${s.id}-${month}`,
      month,
      studentId: s.id,
      classes,
      attended: came,
      summary:
        s.id === "s-yusuf"
          ? back === 1
            ? "Alhamdulillah, Yusuf began As-Saffat this month and kept his Manzil of Juz 24–27 strong. His Ghunnah has improved. He is sometimes rushed at the start of class; reading the Sabaq once aloud before class helps him settle."
            : "Yusuf completed Juz 24 this month, mashaAllah. His Sabqi was consistent all month."
          : s.id === "s-maryam"
            ? back === 1
              ? "Maryam finished Lesson 15 and started Lesson 16. She reads joined letters with confidence and loves the short words."
              : "Maryam worked through the Shaddah lessons with care. Her pronunciation of the throat letters is clear."
            : s.id === "s-farhana"
              ? back === 1
                ? "Farhana completed the meaning of Al-Baqarah 2:1–20 and began the call to worship in 2:21. She prepares before each class and asks thoughtful questions. Her vocabulary grew from 90 to 120 frequent words."
                : "Farhana finished Al-Fatiha with its meaning and reflections, and started Al-Baqarah. Her word-by-word reading is careful and accurate."
              : "Steady progress this month with regular attendance.",
      nextTarget:
        s.id === "s-yusuf"
          ? "Finish As-Saffat and revise Juz 26 twice a week in Manzil."
          : s.id === "s-maryam"
            ? "Finish the Qaidah and begin Nazirah, in sha Allah."
            : s.id === "s-farhana"
              ? "Reach Al-Baqarah 2:39 and learn 30 more frequent words."
              : "Keep a short daily practice at home.",
      teacher: teacherName,
    });
  }
  const { milestones, certificates } = s.id === "s-farhana" ? farhanaExtras(d.anchor, teacherName) : { milestones: [], certificates: [] };
  return { studentId: s.id, tracks, juzDone, tajweed: tajweedFor(s), remarks, homework, reports, milestones, certificates };
}

/** Farhana's milestones and certificates (Batch 4; the plan's student account: one earned certificate, two locked). */
function farhanaExtras(anchor: string, teacher: string): Pick<StudentProgress, "milestones" | "certificates"> {
  const earned = addDays(anchor, -48);
  return {
    milestones: [
      { on: addDays(anchor, -95), title: "First class: Tarjumatul Quran, two days a week" },
      { on: addDays(anchor, -70), title: "Finished the meaning of Al-Fatiha" },
      { on: earned, title: "Certificate: Al-Fatiha, meaning and reflection" },
      { on: addDays(anchor, -20), title: "Finished Al-Baqarah 2:1–20, the three groups of people" },
      { on: addDays(anchor, -6), title: "120 frequent words learnt" },
    ],
    certificates: [
      { id: "ct-s-farhana-1", title: "Al-Fatiha: meaning and reflection", criteria: "Explain the meaning of every ayah of Al-Fatiha in your own words, with its main lessons.", status: "earned", earnedOn: earned, progress: null, teacher },
      { id: "ct-s-farhana-2", title: "300 frequent Quranic words", criteria: "Know the meaning of the 300 words that make up most of the Quran’s text, checked in class.", status: "locked", earnedOn: null, progress: { done: 120, of: 300, unit: "words" }, teacher },
      { id: "ct-s-farhana-3", title: "Al-Baqarah 2:1–39: meaning", criteria: "Explain the meaning of Al-Baqarah 2:1–39, ayah by ayah, in your own words.", status: "locked", earnedOn: null, progress: { done: 25, of: 39, unit: "ayat" }, teacher },
    ],
  };
}

export function createMockProgress(data: () => Dataset): ProgressRepo {
  return { forStudent: async (studentId) => buildProgress(data(), studentId) };
}

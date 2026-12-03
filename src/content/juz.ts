/*
 * The 30 juz of the Quran and the surah range each covers (the standard Madani mushaf division), first ayah to last
 * ayah. Read by JuzGrid (W-STU-04.3; parity audit, 3 Dec 2026): the surah range only, until the progress source is
 * decided (src/data/contracts/progress.ts). Fixed reference data, not owner content.
 */

export type JuzRange = { juz: number; from: string; to: string };

export const JUZ: readonly JuzRange[] = [
  { juz: 1, from: "Al-Fatiha 1:1", to: "Al-Baqarah 2:141" },
  { juz: 2, from: "Al-Baqarah 2:142", to: "Al-Baqarah 2:252" },
  { juz: 3, from: "Al-Baqarah 2:253", to: "Al-Imran 3:92" },
  { juz: 4, from: "Al-Imran 3:93", to: "An-Nisa 4:23" },
  { juz: 5, from: "An-Nisa 4:24", to: "An-Nisa 4:147" },
  { juz: 6, from: "An-Nisa 4:148", to: "Al-Ma’idah 5:81" },
  { juz: 7, from: "Al-Ma’idah 5:82", to: "Al-An’am 6:110" },
  { juz: 8, from: "Al-An’am 6:111", to: "Al-A’raf 7:87" },
  { juz: 9, from: "Al-A’raf 7:88", to: "Al-Anfal 8:40" },
  { juz: 10, from: "Al-Anfal 8:41", to: "At-Tawbah 9:92" },
  { juz: 11, from: "At-Tawbah 9:93", to: "Hud 11:5" },
  { juz: 12, from: "Hud 11:6", to: "Yusuf 12:52" },
  { juz: 13, from: "Yusuf 12:53", to: "Ibrahim 14:52" },
  { juz: 14, from: "Al-Hijr 15:1", to: "An-Nahl 16:128" },
  { juz: 15, from: "Al-Isra 17:1", to: "Al-Kahf 18:74" },
  { juz: 16, from: "Al-Kahf 18:75", to: "Ta-Ha 20:135" },
  { juz: 17, from: "Al-Anbiya 21:1", to: "Al-Hajj 22:78" },
  { juz: 18, from: "Al-Mu’minun 23:1", to: "Al-Furqan 25:20" },
  { juz: 19, from: "Al-Furqan 25:21", to: "An-Naml 27:55" },
  { juz: 20, from: "An-Naml 27:56", to: "Al-Ankabut 29:45" },
  { juz: 21, from: "Al-Ankabut 29:46", to: "Al-Ahzab 33:30" },
  { juz: 22, from: "Al-Ahzab 33:31", to: "Ya-Sin 36:27" },
  { juz: 23, from: "Ya-Sin 36:28", to: "Az-Zumar 39:31" },
  { juz: 24, from: "Az-Zumar 39:32", to: "Fussilat 41:46" },
  { juz: 25, from: "Fussilat 41:47", to: "Al-Jathiyah 45:37" },
  { juz: 26, from: "Al-Ahqaf 46:1", to: "Adh-Dhariyat 51:30" },
  { juz: 27, from: "Adh-Dhariyat 51:31", to: "Al-Hadid 57:29" },
  { juz: 28, from: "Al-Mujadila 58:1", to: "At-Tahrim 66:12" },
  { juz: 29, from: "Al-Mulk 67:1", to: "Al-Mursalat 77:50" },
  { juz: 30, from: "An-Naba 78:1", to: "An-Nas 114:6" },
];

/** "Ya-Sin 36:28 to Az-Zumar 39:31". */
export const juzRange = (n: number) => {
  const j = JUZ[n - 1];
  return j ? `${j.from} to ${j.to}` : null;
};

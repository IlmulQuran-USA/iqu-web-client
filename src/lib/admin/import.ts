import type { CourseId } from "../../content/pricing.ts";
import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import { checkFile, levelCounts, resultsCsv, type Level, type PreviewRow } from "../server/import/students.ts";
import type { ImportRow, OpBody } from "./ops.ts";

/*
 * CSV import for the admin (portal Batch 2; live plugin P12), wired to the
 * P5 parser and validator (src/lib/server/import/students.ts): the same
 * 22 columns, limits (1 MB, 500 rows), row checks, warnings and results
 * file. Step 1 checks the file and writes nothing (the preview, also
 * "Validate only"); step 2 checks the same file again and imports the rows
 * that passed, as one op (so the mock keeps it for the session and the
 * audit log records it). The checked file is kept for 1 hour, as live.
 * SERVER ONLY (node:crypto through the parser).
 */

export const IMPORT_KEEP_MS = 3_600_000;

/** The plugin's pricing key → the course record it becomes (qaidah covers Qaidah and Nazirah; it opens as Qaidah). */
const COURSE_OF_KEY: Record<string, CourseId> = {
  qaidah: "noorani-qaidah",
  hifz: "quran-hifz",
  arabic: "quranic-arabic-level-1",
  tarjumatul_quran: "tarjumatul-quran",
  islamic_studies: "islamic-studies",
};

export type ImportPreview = {
  file: string;
  sha: string;
  created: number;
  dry: boolean;
  counts: Record<Level, number>;
  rows: { line: number; name: string; email: string; course: string; days: number; netCents: number; level: Level; messages: string[] }[];
  /** The results file (every row with OK / WARNING / ERROR and its messages). */
  resultsCsv: string;
};

const duplicateIn = (s: AdminSnapshot) => (first: string, last: string, email: string) =>
  s.registrations.some((r) => r.program === "monthly" && r.firstName.toLowerCase() === first.toLowerCase() && r.lastName.toLowerCase() === last.toLowerCase() && r.email.toLowerCase() === email.toLowerCase());

/** Step 1: read and check; nothing is written. */
export async function checkImport(bytes: Uint8Array, name: string, s: AdminSnapshot, opts: { now: Date; user: string; dry: boolean }): Promise<{ error: string } | { preview: ImportPreview; passed: PreviewRow[] }> {
  const state = await checkFile(bytes, name, { now: opts.now, adminLogin: opts.user, user: opts.user, dry: opts.dry, isDuplicate: duplicateIn(s) });
  if ("error" in state) return state;
  return {
    preview: {
      file: state.file,
      sha: state.sha,
      created: state.created,
      dry: state.dry,
      counts: levelCounts(state.preview),
      rows: state.preview.map((r) => ({
        line: r.line,
        name: `${r.in.first_name} ${r.in.last_name}`.trim(),
        email: r.in.email,
        course: r.in.course || (r.in.course_raw ? `${r.in.course_raw} (not found)` : ""),
        days: r.in.days,
        netCents: Math.round(r.net * 100),
        level: r.level,
        messages: [...r.errors, ...r.warnings],
      })),
      resultsCsv: resultsCsv(state),
    },
    passed: state.preview.filter((r) => r.level !== "error"),
  };
}

/** A checked row → the op's row. Zakat on a reduction (or with no course yet) sets the fund to Zakat (AS:426-432); otherwise a reduction has no fund (the ledger then warns). */
export function importRowOf(r: PreviewRow): ImportRow {
  const courseId = COURSE_OF_KEY[r.in.course] ?? null;
  const agreedCents = r.in.use_agreed && !r.in.agreed_fee_invalid ? Math.round(r.in.agreed_fee * 100) : null;
  const grossCents = Math.round(r.gross * 100);
  const reduced = agreedCents !== null && (courseId === null || agreedCents < grossCents);
  return {
    first: r.in.first_name,
    last: r.in.last_name,
    guardian: r.in.guardian_name,
    email: r.in.email,
    whatsapp: r.in.whatsapp,
    courseId,
    days: r.in.days,
    agreedCents,
    fund: r.in.zakat && reduced ? "zakat" : null,
    note: r.in.note,
  };
}

/**
 * Step 2: the same file, checked again. Refused when the file differs from
 * the one previewed, the preview is over an hour old, or it was a
 * "Validate only" check.
 */
export async function importOp(
  bytes: Uint8Array,
  name: string,
  s: AdminSnapshot,
  opts: { now: Date; user: string; sha: string; created: number },
): Promise<{ error: string } | { op: OpBody; preview: ImportPreview }> {
  if (!opts.sha || !Number.isFinite(opts.created)) return { error: "This preview has expired. Please upload the file again." };
  if (opts.now.getTime() - opts.created > IMPORT_KEEP_MS) return { error: "The checked file has expired (it is kept for 1 hour). Please upload it again." };
  const checked = await checkImport(bytes, name, s, { now: opts.now, user: opts.user, dry: false });
  if ("error" in checked) return checked;
  if (checked.preview.sha !== opts.sha) return { error: "This is not the file that was checked. Upload it again to check it first." };
  return { op: { k: "import", sha: checked.preview.sha, file: checked.preview.file, rows: checked.passed.map(importRowOf) }, preview: checked.preview };
}

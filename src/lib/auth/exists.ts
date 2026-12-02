import type { DataSource } from "../../data/contracts/index.ts";
import type { Account } from "../../data/contracts/people.ts";

/*
 * Does this portal detail page exist for this person? (portal Batch 4,
 * Batch 3 open item.) With Cache Components a page streams its shell before
 * notFound() runs, so a missing or someone else's record would answer
 * HTTP 200 with the not-found UI. The proxy asks here first and, on a no,
 * rewrites to a path no route matches: a real 404, before any page code runs
 * and with nothing of the record read into the response.
 *
 * Every lookup is inside the person's own view (the family's, the adult
 * learner's, or the admin's snapshot), exactly as the page does it, so the
 * answer is "no" for another family's child just as for an id that never
 * existed. The pages keep their own notFound() as a second line.
 *
 *   true   the record is there for this person
 *   false  missing or not theirs: 404
 *   null   not a detail page this module knows
 */

type Check = (id: string, who: Account, data: DataSource) => Promise<boolean>;

const familyView = (who: Account, data: DataSource) => (who.familyId ? data.family.view(who.familyId) : Promise.resolve(null));
const learnerView = (who: Account, data: DataSource) => (who.studentId ? data.family.learner(who.studentId) : Promise.resolve(null));

async function reportOf(id: string, studentIds: string[], data: DataSource): Promise<boolean> {
  const all = await Promise.all(studentIds.map((s) => data.progress.forStudent(s)));
  return all.some((p) => p?.reports.some((r) => r.id === id));
}

const paid = (s: string) => s === "paid" || s === "refunded";

const RULES: [RegExp, Check][] = [
  // The family (Batch 3).
  [/^\/p\/children\/([^/]+)$/, async (id, who, d) => !!(await familyView(who, d))?.children.some((c) => c.id === id)],
  [/^\/p\/reports\/([^/]+)$/, async (id, who, d) => reportOf(id, (await familyView(who, d))?.children.map((c) => c.id) ?? [], d)],
  [/^\/p\/billing\/receipts\/([^/]+)$/, async (id, who, d) => !!(await familyView(who, d))?.billing?.payments.some((p) => p.id === id && paid(p.status))],
  // /p/messages/new is its own page, not a thread.
  [/^\/p\/messages\/(?!new$)([^/]+)$/, async (id, who, d) => !!(await familyView(who, d))?.threads.some((t) => t.id === id)],
  // The adult learner (Batch 4).
  [/^\/s\/classroom\/([^/]+)$/, async (id, who, d) => !!(await learnerView(who, d))?.sessions.some((s) => s.id === id)],
  [/^\/s\/reports\/([^/]+)$/, async (id, who, d) => reportOf(id, who.studentId ? [who.studentId] : [], d)],
  [/^\/s\/certificates\/([^/]+)$/, async (id, who, d) => !!who.studentId && !!(await d.progress.forStudent(who.studentId))?.certificates.some((c) => c.id === id && c.status === "earned")],
  [/^\/s\/billing\/receipts\/([^/]+)$/, async (id, who, d) => !!(await learnerView(who, d))?.billing?.payments.some((p) => p.id === id && paid(p.status))],
  [/^\/s\/messages\/(?!new$)([^/]+)$/, async (id, who, d) => !!(await learnerView(who, d))?.threads.some((t) => t.id === id)],
  // The teacher (Batch 5): only a student they teach, looked up inside their own view.
  [/^\/t\/students\/([^/]+)$/, async (id, who, d) => !!who.teacherId && !!(await d.teaching.student(who.teacherId, id))],
  // The admin (Batch 2).
  [/^\/a\/registrations\/([^/]+)$/, async (id, _who, d) => (await d.admin.snapshot()).registrations.some((r) => r.reference === id)],
  [/^\/a\/billing\/families\/([^/]+)$/, async (id, _who, d) => (await d.admin.snapshot()).billing.some((b) => b.familyId === id)],
  [/^\/a\/billing\/payouts\/([^/]+)$/, async (id, _who, d) => (await d.admin.snapshot()).payouts.some((p) => p.id === id)],
];

/** The Friday confirmation's week, as its page reads it ("2026-W48"); anything else is a 404 even signed out. */
const CONFIRM = /^\/p\/confirm\/([^/]+)$/;
const WEEK = /^\d{4}-W\d{2}$/;

/** A detail path this module checks (so the proxy only does the work there). */
export function isDetailPath(pathname: string): boolean {
  return CONFIRM.test(pathname) || RULES.some(([re]) => re.test(pathname));
}

function segment(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

/** The confirmation link's week (no sign-in needed): false when it is not a week at all. */
export function confirmWeekShape(pathname: string): boolean | null {
  const m = CONFIRM.exec(pathname);
  if (!m) return null;
  const week = segment(m[1]);
  return !!week && WEEK.test(week);
}

export async function detailExists(pathname: string, who: Account, data: DataSource): Promise<boolean | null> {
  for (const [re, check] of RULES) {
    const m = re.exec(pathname);
    if (!m) continue;
    const id = segment(m[1]);
    if (!id || id.length > 120) return false;
    return check(id, who, data);
  }
  return null;
}

import type { AdminSnapshot } from "../../data/contracts/admin.ts";

/*
 * The admin's global search (plan §4.5 shell: "a global search (students, teachers, refs) in the topbar";
 * wireframe A0). One box finds a student, a family, a teacher or an enrolment reference, by name, email,
 * WhatsApp digits or IQU number, and links to the page that holds it. Server only: nothing about families
 * reaches the browser until the admin searches.
 */

export type SearchHit = { kind: "student" | "family" | "teacher" | "enrolment"; title: string; detail: string; href: string };

export const SEARCH_LIMIT = 8;

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
const digits = (s: string) => s.replace(/\D/g, "");

/** True when every word of the query is in the text, or the query's digits (4+) are in its digits. */
export function matches(query: string, ...parts: (string | null | undefined)[]): boolean {
  const text = norm(parts.filter(Boolean).join(" "));
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  if (words.every((w) => text.includes(w))) return true;
  const d = digits(query);
  return d.length >= 4 && digits(parts.join(" ")).includes(d);
}

export function globalSearch(s: AdminSnapshot, raw: string): { groups: { label: string; hits: SearchHit[]; more: number }[]; total: number } {
  const q = raw.trim().slice(0, 80);
  if (q.length < 2) return { groups: [], total: 0 };
  const refOf = new Map(s.registrations.filter((r) => r.studentId).map((r) => [r.studentId!, r.reference]));
  const family = new Map(s.families.map((f) => [f.id, f]));

  const students: SearchHit[] = s.students
    .filter((x) => matches(q, `${x.firstName} ${x.lastName}`, x.id, refOf.get(x.id)))
    .map((x) => {
      const ref = refOf.get(x.id);
      const f = family.get(x.familyId);
      const state = x.status === "active" ? "" : x.status === "left" ? " · Left" : " · Archived";
      return {
        kind: "student",
        title: `${x.firstName} ${x.lastName}`,
        detail: `${ref ?? "No enrolment record"} · ${f ? `family of ${f.guardianName}` : "no family"}${state}`,
        href: ref ? `/a/registrations/${ref}` : f ? `/a/billing/families/${f.id}` : "/a/students",
      };
    });
  const families: SearchHit[] = s.families
    .filter((f) => matches(q, f.guardianName, f.email, s.profiles.find((p) => p.familyId === f.id)?.phone))
    .map((f) => ({
      kind: "family",
      title: f.guardianName,
      detail: `${f.email} · ${f.studentIds.length} ${f.studentIds.length === 1 ? "student" : "students"}`,
      href: `/a/billing/families/${f.id}`,
    }));
  const teachers: SearchHit[] = s.teachers
    .filter((t) => matches(q, t.name))
    .map((t) => ({ kind: "teacher", title: t.name, detail: t.status === "setup" ? "Setting up · Zoom not linked" : "Teacher", href: "/a/reports/teachers" }));
  // Enrolments with no student yet (new, waiting, declined) are found by reference, name, email or WhatsApp.
  const enrolments: SearchHit[] = s.registrations
    .filter((r) => !r.studentId && matches(q, r.reference, `${r.firstName} ${r.lastName}`, r.email, r.whatsapp, r.guardianName))
    .map((r) => ({ kind: "enrolment", title: `${r.firstName} ${r.lastName}`, detail: `${r.reference} · ${r.email}`, href: `/a/registrations/${r.reference}` }));

  const groups = [
    { label: "Students", hits: students },
    { label: "Families", hits: families },
    { label: "Teachers", hits: teachers },
    { label: "Enrolments not yet students", hits: enrolments },
  ]
    .filter((g) => g.hits.length)
    .map((g) => ({ label: g.label, hits: g.hits.slice(0, SEARCH_LIMIT), more: Math.max(0, g.hits.length - SEARCH_LIMIT) }));
  return { groups, total: students.length + families.length + teachers.length + enrolments.length };
}

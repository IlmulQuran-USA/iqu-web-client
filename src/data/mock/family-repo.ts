import { validateFamilyOp, type FamilyOp } from "../../lib/family/ops.ts";
import { buildNotices } from "../../lib/family/notices.ts";
import type { Op } from "../../lib/admin/ops.ts";
import type { AdminSnapshot } from "../contracts/admin.ts";
import type { FamilyRepo, FamilySession, FamilyView, LearnerView } from "../contracts/family.ts";
import type { AdminRepo, OpStore } from "../contracts/index.ts";
import type { Dataset } from "./build.ts";
import { buildProgress } from "./progress.ts";

/*
 * The family repository over the mock data (SERVER ONLY; portal Batch 3).
 * It reads the same snapshot as the admin, with the session's changes
 * applied, so a parent's message is in the admin's inbox and on that
 * family's page as soon as it is sent (owner answer 7), and the admin's
 * reply is in the family's messages. Each view is cut down to one family:
 * that family's children, their teachers (name only), their classes (status
 * and length, never the Zoom minutes: owner answer 8), its billing, its
 * threads, its notices and its weekly confirmations. Nothing is sent.
 */

const randomId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, "").slice(0, 12);

/**
 * One family's slice of the snapshot. Exported for the role-guard tests.
 * With `only`, the slice is cut to that one student (an adult learner's own
 * view, Batch 4): her classes, her teacher, her reports, notices worded to
 * her, and no weekly confirmations.
 */
export function familySlice(snap: AdminSnapshot, familyId: string, data: Dataset | null, only?: string): FamilyView | null {
  const family = snap.families.find((f) => f.id === familyId);
  const profile = snap.profiles.find((p) => p.familyId === familyId);
  if (!family || !profile) return null;
  const children = snap.students.filter((s) => s.familyId === familyId && s.status !== "archived" && (!only || s.id === only));
  const ids = new Set(children.map((c) => c.id));
  const teacherIds = new Set(children.map((c) => c.teacherId).filter(Boolean));
  const teachers = snap.teachers.filter((t) => teacherIds.has(t.id)).map((t) => ({ id: t.id, name: t.name, gender: t.gender }));
  // The overlap is dropped here, at the edge: no family page can show it.
  const sessions: FamilySession[] = snap.sessions
    .filter((s) => ids.has(s.studentId))
    .map((s) => ({ id: s.id, studentId: s.studentId, teacherId: s.teacherId, courseId: s.courseId, startsAt: s.startsAt, minutes: s.minutes, kind: s.kind, state: s.state, status: s.status }));
  const billing = snap.billing.find((b) => b.familyId === familyId) ?? null;
  const threads = snap.threads.filter((t) => t.familyId === familyId);
  const confirmations = only ? [] : snap.confirmations.filter((c) => c.familyId === familyId);
  const reports = data ? children.flatMap((c) => buildProgress(data, c.id)?.reports ?? []) : [];
  const now = new Date(snap.now);
  const notices = buildNotices({ now, zone: profile.zone, children, sessions, billing, threads, confirmations, reports, read: snap.noticesRead[familyId] ?? [], self: !!only });
  const submissions = snap.homework.filter((h) => h.familyId === familyId && ids.has(h.studentId));
  return { now: snap.now, profile, family, children, teachers, sessions, billing, threads, notices, confirmations, submissions };
}

/** An adult learner's own view (Batch 4): her own account, cut to her own student record. null for anyone who is not an adult learner. */
export function learnerSlice(snap: AdminSnapshot, studentId: string, data: Dataset | null): LearnerView | null {
  const student = snap.students.find((s) => s.id === studentId && s.adult && s.status !== "archived");
  if (!student) return null;
  const view = familySlice(snap, student.familyId, data, student.id);
  if (!view) return null;
  return { ...view, student };
}

export function createMockFamily(admin: AdminRepo, store: OpStore, clock: () => Date, data: () => Dataset): FamilyRepo {
  return {
    async view(familyId) {
      return familySlice(await admin.snapshot(), familyId, data());
    },
    async learner(studentId) {
      return learnerSlice(await admin.snapshot(), studentId, data());
    },
    async apply(body, actor) {
      const snap = await admin.snapshot();
      const error = validateFamilyOp(body, snap, actor);
      if (error) return { ok: false, error };
      // Homework is handed in only for an item her teacher set and that is still due (progress: SOURCE PENDING).
      if ((body.k === "learner.homework" || body.k === "parent.homework") && !buildProgress(data(), body.studentId)?.homework.some((h) => h.id === body.homeworkId && h.status === "due")) return { ok: false, error: "This homework is not available." };
      const op = { ...body, id: randomId(), at: clock().toISOString(), actor: actor.name, roles: [actor.role === "student" ? "student" : "parent"] } as FamilyOp;
      const saved = await store.append(op as unknown as Op);
      return saved === true ? { ok: true, id: op.id } : { ok: false, error: saved };
    },
    async confirmation(familyId, week) {
      const snap = await admin.snapshot();
      return snap.confirmations.find((c) => c.familyId === familyId && c.week === week) ?? null;
    },
  };
}

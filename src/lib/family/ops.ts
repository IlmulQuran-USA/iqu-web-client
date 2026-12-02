import type { AdminSnapshot } from "../../data/contracts/admin.ts";
import type { Attachment, FamilyActor, FamilyOpBody } from "../../data/contracts/family.ts";
import { attachmentProblem } from "./attachments.ts";

/*
 * What a parent can change (portal Batch 3), as ops in the same session
 * store as the admin's, so a parent's message lands in the admin's inbox and
 * on that family's page (owner answer 7: parents' messages go to the team).
 *
 *   validateFamilyOp  the rules; above all, a parent acts on their own
 *                     family only (the family id comes from the session)
 *   applyFamilyOp     the effect on the shared snapshot, with an audit entry
 *
 * Pure: no I/O, no clock (the op carries its time). Nothing is sent.
 */

export type { FamilyActor };
export type FamilyOp = FamilyOpBody & { id: string; at: string; actor: string; roles: string[] };

export const FAMILY_OPS = new Set<FamilyOpBody["k"]>(["parent.message", "parent.reply", "parent.profile", "parent.read", "parent.confirm", "parent.homework", "learner.homework", "learner.feedback"]);
/** Sent to another person (the team): kept past the sender's sign-out so the team's view shows it (src/lib/admin/op-store.ts). */
export const DELIVERED_OPS = new Set<FamilyOpBody["k"]>(["parent.message", "parent.reply", "parent.confirm", "parent.homework", "learner.homework", "learner.feedback"]);

/** The zones a family can choose (US and Canada), with the words shown in the list. */
export const ZONE_LABELS = {
  "America/New_York": "Eastern Time (New York)",
  "America/Toronto": "Eastern Time (Toronto)",
  "America/Chicago": "Central Time (Chicago, Houston)",
  "America/Winnipeg": "Central Time (Winnipeg)",
  "America/Regina": "Central Time, no daylight saving (Saskatchewan)",
  "America/Denver": "Mountain Time (Denver)",
  "America/Edmonton": "Mountain Time (Edmonton, Calgary)",
  "America/Phoenix": "Mountain Time, no daylight saving (Arizona)",
  "America/Los_Angeles": "Pacific Time (Los Angeles, Seattle)",
  "America/Vancouver": "Pacific Time (Vancouver)",
  "America/Anchorage": "Alaska Time",
  "Pacific/Honolulu": "Hawaii Time",
  "America/Halifax": "Atlantic Time (Halifax)",
  "America/St_Johns": "Newfoundland Time",
} as const;
export const ZONES = Object.keys(ZONE_LABELS) as (keyof typeof ZONE_LABELS)[];

const MAX_TEXT = 2000;

const fileProblem = (file: Attachment | null | undefined) => (file ? attachmentProblem(file) : null);

export function validateFamilyOp(op: FamilyOpBody, s: AdminSnapshot, actor: FamilyActor): string | null {
  if (!actor.familyId || op.familyId !== actor.familyId) return "This belongs to another family.";
  if (!s.families.some((f) => f.id === op.familyId)) return "This family no longer exists.";
  // An adult learner acts for herself only: her own student record in her own account (Batch 4).
  const learner = actor.role === "student";
  if (learner && (!actor.studentId || !s.students.some((x) => x.id === actor.studentId && x.familyId === op.familyId && x.adult))) return "This belongs to another student.";
  if ((op.k === "learner.homework" || op.k === "learner.feedback") && (!learner || op.studentId !== actor.studentId)) return "This belongs to another student.";
  // A parent hands in for one of their own children only (owner, 2 Dec 2026); an adult learner uses her own op.
  if (op.k === "parent.homework" && (learner || !s.students.some((x) => x.id === op.studentId && x.familyId === op.familyId && x.status !== "archived"))) return "Choose one of your children.";
  switch (op.k) {
    case "parent.message":
      if (!op.subject.trim() || op.subject.length > 120) return "Give your message a short subject (up to 120 characters).";
      if (!op.text.trim()) return "Write your message.";
      if (op.text.length > MAX_TEXT) return "Keep your message under 2,000 characters.";
      if (op.studentId && learner && op.studentId !== actor.studentId) return "This belongs to another student.";
      if (op.studentId && !s.students.some((x) => x.id === op.studentId && x.familyId === op.familyId)) return "Choose one of your children.";
      return fileProblem(op.file);
    case "parent.reply": {
      const t = s.threads.find((x) => x.id === op.threadId);
      if (!t || t.familyId !== op.familyId) return "This conversation is not available.";
      if (!op.text.trim()) return "Write your reply.";
      return op.text.length > MAX_TEXT ? "Keep your reply under 2,000 characters." : fileProblem(op.file);
    }
    case "parent.profile":
      if (!op.guardianName.trim() || op.guardianName.length > 150) return "Enter your name.";
      if (op.phone.replace(/\D/g, "").length < 7) return "Enter a phone or WhatsApp number with its country code.";
      // A zone from the list, or the one the family already has (set by our team, e.g. outside North America).
      return (ZONES as readonly string[]).includes(op.zone) || s.profiles.find((p) => p.familyId === op.familyId)?.zone === op.zone ? null : "Choose your time zone.";
    case "parent.read":
      return op.noticeIds.length <= 200 ? null : "Too many notices at once.";
    case "parent.confirm": {
      const w = s.confirmations.find((c) => c.week === op.week && c.familyId === op.familyId);
      if (!w) return "This week is not available.";
      if (w.answer) return "You already answered for this week. Thank you.";
      if (!op.ok && op.comment.trim().length < 3) return "Tell us briefly what was wrong, so our team can check.";
      return op.comment.length > 1000 ? "Keep your note under 1,000 characters." : null;
    }
    case "learner.homework":
    case "parent.homework":
      if (!/^hw-[\w-]+$/.test(op.homeworkId) ||!op.homeworkId.startsWith(`hw-${op.studentId}-`)) return "This homework is not available.";
      if (s.homework.some((h) => h.homeworkId === op.homeworkId)) return op.k === "parent.homework" ? "This was already handed in." : "You already handed this in.";
      if (!op.text.trim() && !op.file) return "Write your answer or attach a file.";
      return op.text.length > MAX_TEXT ? "Keep your answer under 2,000 characters." : fileProblem(op.file);
    case "learner.feedback":
      if (op.text.trim().length < 3) return "Write your feedback.";
      return op.text.length > MAX_TEXT ? "Keep your feedback under 2,000 characters." : fileProblem(op.file);
  }
}

export function applyFamilyOp(s: AdminSnapshot, op: FamilyOp): void {
  const audit = (entity: string, entityId: string, after: string) =>
    s.audit.unshift({ id: `au-${op.id}`, at: op.at, actor: op.actor, actorRoles: op.roles.includes("student") ? ["student"] : ["parent"], action: op.k, entity, entityId, amountCents: null, reason: null, before: null, after });
  switch (op.k) {
    case "parent.message": {
      const id = `th-p-${op.id}`;
      const child = op.studentId ? s.students.find((x) => x.id === op.studentId) : undefined;
      s.threads.unshift({ id, familyId: op.familyId, subject: child && !op.subject.trim().toLowerCase().startsWith(child.firstName.toLowerCase()) ? `${child.firstName}: ${op.subject.trim()}` : op.subject.trim(), messages: [{ id: `m-${op.id}`, from: "parent", name: op.actor, at: op.at, text: op.text.trim(), attachment: op.file ?? null }], readUpTo: null });
      audit("message", id, op.roles.includes("student") ? "new message from the student" : "new message from the family");
      return;
    }
    case "parent.reply": {
      const t = s.threads.find((x) => x.id === op.threadId)!;
      t.messages.push({ id: `m-${op.id}`, from: "parent", name: op.actor, at: op.at, text: op.text.trim(), attachment: op.file ?? null });
      audit("message", t.id, op.roles.includes("student") ? "reply from the student" : "reply from the family");
      return;
    }
    case "parent.profile": {
      const p = s.profiles.find((x) => x.familyId === op.familyId)!;
      Object.assign(p, { guardianName: op.guardianName.trim(), phone: op.phone.trim(), zone: op.zone, notify: op.notify });
      const f = s.families.find((x) => x.id === op.familyId)!;
      f.guardianName = op.guardianName.trim();
      f.zone = op.zone;
      audit("family", op.familyId, "profile updated by the family");
      return;
    }
    case "parent.read": {
      const read = new Set([...(s.noticesRead[op.familyId] ?? []), ...op.noticeIds]);
      s.noticesRead[op.familyId] = [...read];
      return;
    }
    case "parent.confirm": {
      const w = s.confirmations.find((c) => c.week === op.week && c.familyId === op.familyId)!;
      w.answer = { at: op.at, ok: op.ok, comment: op.comment.trim() || null };
      if (!op.ok) s.flags.unshift({ id: `fl-wk-${op.id}`, kind: "problem", title: "Family says this week was wrong", who: `${s.families.find((f) => f.id === op.familyId)?.guardianName ?? ""} · week ${op.week}`, at: op.at, action: "Review", resolved: false });
      audit("confirmation", op.week, op.ok ? "the family confirmed the week" : `the family says something was wrong: ${op.comment.trim()}`);
      return;
    }
    case "learner.homework":
      s.homework.push({ id: `hs-${op.id}`, familyId: op.familyId, studentId: op.studentId, homeworkId: op.homeworkId, at: op.at, text: op.text.trim(), file: op.file, by: { role: "student", name: op.actor } });
      audit("homework", op.homeworkId, "homework handed in by the student");
      return;
    case "parent.homework": {
      s.homework.push({ id: `hs-${op.id}`, familyId: op.familyId, studentId: op.studentId, homeworkId: op.homeworkId, at: op.at, text: op.text.trim(), file: op.file, by: { role: "parent", name: op.actor } });
      const child = s.students.find((x) => x.id === op.studentId);
      audit("homework", op.homeworkId, `homework handed in by the family for ${child?.firstName ?? "their child"}`);
      return;
    }
    case "learner.feedback":
      s.feedback.unshift({ id: `fb-${op.id}`, from: "student", name: op.actor, at: op.at, text: op.text.trim(), attachment: op.file?.name ?? null, note: "" });
      audit("feedback", `fb-${op.id}`, "feedback from the student");
      return;
  }
}

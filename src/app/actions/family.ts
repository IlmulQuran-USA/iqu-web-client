"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getData } from "@/data";
import { dateIn, shortDayIn, timeWithZone } from "@/components/portal/format";
import type { Attachment, FamilyActor, FamilyOpBody, FamilyProfile, NotifyChannel, NotifyEvent } from "@/data/contracts/family";
import { getViewer, requireArea, type Viewer } from "@/lib/auth/viewer";
import { readAttachment } from "@/lib/family/attachments";
import { linkSecret, verifyLink } from "@/lib/family/signed-link";
import { portalEnabled } from "@/lib/site-env";

/*
 * The family's write path (portal Batch 3). Every family form posts here:
 * the signed-in parent is checked again, the family id is taken from the
 * session (never from the form), the op is validated by the same rules the
 * live adapter will use (src/lib/family/ops.ts), and kept for the session
 * (owner answer 1). Messages go to our team (owner answer 7) and show in the
 * admin's inbox and on that family's page. Nothing is sent or charged.
 */

export type FamilyActionState = {
  status: "idle" | "ok" | "error";
  message?: string;
  /** Field name → message, for the error summary and the fields. */
  fields?: Record<string, string>;
  at?: number;
};

const s = (form: FormData, name: string, max = 4000) => String(form.get(name) ?? "").slice(0, max);
const fail = (message: string, fields?: Record<string, string>): FamilyActionState => ({ status: "error", message, fields, at: Date.now() });

/** Which field each rule's message belongs to, for the summary's anchors. */
function fieldOf(k: FamilyOpBody["k"], message: string): string | undefined {
  if (/can’t be attached|^This file|attachment could not/i.test(message)) return "file";
  if (k === "parent.message") return /subject/i.test(message) ? "subject" : /children/i.test(message) ? "studentId" : "text";
  if (k === "parent.reply") return "text";
  if (k === "parent.profile") return /name/i.test(message) ? "guardianName" : /phone/i.test(message) ? "phone" : /zone/i.test(message) ? "zone" : undefined;
  if (k === "parent.confirm") return /wrong|note/i.test(message) ? "comment" : undefined;
  if (k === "learner.homework" || k === "learner.feedback" || k === "parent.homework") return /available|already|children/i.test(message) ? undefined : "text";
  return undefined;
}

async function run(op: FamilyOpBody, actor: FamilyActor): Promise<{ ok: true; id: string } | { ok: false; state: FamilyActionState }> {
  const result = await getData().family.apply(op, actor);
  if (!result.ok) {
    const field = fieldOf(op.k, result.error);
    return { ok: false, state: fail(result.error, field ? { [field]: result.error } : undefined) };
  }
  revalidatePath(actor.role === "student" ? "/s" : "/p", "layout");
  revalidatePath("/a", "layout");
  return { ok: true, id: result.id };
}

/**
 * Who is acting (Batch 4: the family's and the adult learner's forms share
 * these actions). The area only chooses which sign-in check runs; the
 * person, the family id and the student id come from the session.
 */
type Who = { actor: FamilyActor; familyId: string; base: "/p" | "/s"; viewer: Viewer };
async function who(area: unknown): Promise<Who> {
  if (area === "s") {
    const viewer = await requireArea("s");
    const familyId = viewer.familyId ?? "";
    return { viewer, familyId, base: "/s", actor: { name: viewer.name, familyId, role: "student", studentId: viewer.studentId } };
  }
  const viewer = await requireArea("p");
  const familyId = viewer.familyId ?? "";
  return { viewer, familyId, base: "/p", actor: { name: viewer.name, familyId, role: "parent", studentId: null } };
}

/** The attachment a form sent: its name, size and type only (the file stays in the browser on the preview). */
function attachment(form: FormData): { file: Attachment | null } | { error: FamilyActionState } {
  const file = readAttachment(form.get("file"));
  if (typeof file === "string") return { error: fail(file, { file }) };
  return { file: file ?? null };
}

/** A new message to our team (optionally about one child). On success it opens the conversation. */
export async function sendMessage(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who(form.get("area"));
  const a = attachment(form);
  if ("error" in a) return a.error;
  const studentId = w.actor.role === "student" ? null : s(form, "studentId", 40) || null;
  const op: FamilyOpBody = { k: "parent.message", familyId: w.familyId, subject: s(form, "subject", 200), text: s(form, "text", 2100), studentId, file: a.file };
  const done = await run(op, w.actor);
  if (!done.ok) return done.state;
  redirect(`${w.base}/messages/th-p-${done.id}?sent=1`);
}

export async function sendReply(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who(form.get("area"));
  const a = attachment(form);
  if ("error" in a) return a.error;
  const op: FamilyOpBody = { k: "parent.reply", familyId: w.familyId, threadId: s(form, "threadId", 80), text: s(form, "text", 2100), file: a.file };
  const done = await run(op, w.actor);
  return done.ok ? { status: "ok", message: getData().mode === "mock" ? "Reply sent to our team. Preview: nothing was emailed." : "Reply sent to our team.", at: Date.now() } : done.state;
}

const EVENTS: NotifyEvent[] = ["class_change", "missed_class", "payment", "report", "message"];
const CHANNELS: NotifyChannel[] = ["email", "inApp"];

export async function saveProfile(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who(form.get("area"));
  const notify = Object.fromEntries(EVENTS.map((e) => [e, Object.fromEntries(CHANNELS.map((c) => [c, form.get(`notify.${e}.${c}`) === "on"]))])) as FamilyProfile["notify"];
  const op: FamilyOpBody = { k: "parent.profile", familyId: w.familyId, guardianName: s(form, "guardianName", 160), phone: s(form, "phone", 40), zone: s(form, "zone", 64), notify };
  const done = await run(op, w.actor);
  return done.ok ? { status: "ok", message: "Saved. Times across your portal now show in this time zone.", at: Date.now() } : done.state;
}

/** The notices of the person's own view: the family's, or the adult learner's own. */
async function noticesOf(w: Who) {
  const data = getData();
  const view = w.actor.role === "student" ? await data.family.learner(w.viewer.studentId ?? "") : await data.family.view(w.familyId);
  return view?.notices ?? [];
}

/** Marks every unread notice read (the ids come from the person's own view, never from the form). */
export async function markAllRead(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who(form.get("area"));
  const unread = (await noticesOf(w)).filter((n) => !n.read).map((n) => n.id);
  if (!unread.length) return { status: "ok", message: "Everything is already read.", at: Date.now() };
  const done = await run({ k: "parent.read", familyId: w.familyId, noticeIds: unread }, w.actor);
  return done.ok ? { status: "ok", message: "All notifications marked as read.", at: Date.now() } : done.state;
}

/** Notices seen on the page they point to (a conversation once opened). Only ids from the person's own view are kept. */
export async function markSeen(ids: string[], area: "p" | "s" = "p"): Promise<void> {
  const w = await who(area);
  const unread = new Set((await noticesOf(w)).filter((n) => !n.read).map((n) => n.id));
  const noticeIds = ids.filter((id) => unread.has(id)).slice(0, 50);
  if (noticeIds.length) await run({ k: "parent.read", familyId: w.familyId, noticeIds }, w.actor);
}

/** An adult learner hands in homework her teacher set (text and/or a file's name). Progress source: pending. */
export async function submitHomework(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who("s");
  const a = attachment(form);
  if ("error" in a) return a.error;
  const op: FamilyOpBody = { k: "learner.homework", familyId: w.familyId, studentId: w.viewer.studentId ?? "", homeworkId: s(form, "homeworkId", 80), text: s(form, "text", 2100), file: a.file };
  const done = await run(op, w.actor);
  if (!done.ok) return done.state;
  // It moves to "Handed in": the page opens there and says so.
  redirect(`/s/homework?tab=submitted&sent=${encodeURIComponent(op.homeworkId)}#${encodeURIComponent(op.homeworkId)}`);
}

/**
 * A parent hands in homework for one of their own children (owner, 2 Dec 2026: children have no login of
 * their own). The family comes from the session; the child id from the form is checked against that family
 * (src/lib/family/ops.ts), so another family's child is refused. It goes to our team, like the learner's.
 */
export async function submitChildHomework(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who("p");
  const a = attachment(form);
  if ("error" in a) return a.error;
  const studentId = s(form, "studentId", 80);
  const op: FamilyOpBody = { k: "parent.homework", familyId: w.familyId, studentId, homeworkId: s(form, "homeworkId", 80), text: s(form, "text", 2100), file: a.file };
  const done = await run(op, w.actor);
  if (!done.ok) return done.state;
  redirect(`/p/children/${encodeURIComponent(studentId)}?sent=${encodeURIComponent(op.homeworkId)}#${encodeURIComponent(op.homeworkId)}`);
}

/**
 * "Request a reschedule" (plan §4.2 /s/schedule): which class, the times that
 * suit her and a note, sent to our team as a message (owner answer 7: the
 * team arranges every change). The class is looked up among her own; its day
 * and time are written in her zone, with its label.
 */
export async function requestReschedule(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who("s");
  const view = await getData().family.learner(w.viewer.studentId ?? "");
  if (!view || view.family.id !== w.familyId) return fail("Your schedule could not be found. Please sign in again.");
  const session = view.sessions.find((x) => x.id === s(form, "sessionId", 80) && x.state === "upcoming");
  if (!session) return fail("Choose one of your upcoming classes.", { sessionId: "Choose one of your upcoming classes." });
  const preferred = s(form, "preferred", 600).trim();
  const note = s(form, "note", 1200).trim();
  if (preferred.length < 3) return fail("Tell us which days and times suit you.", { preferred: "Tell us which days and times suit you." });
  const zone = view.profile.zone;
  const at = new Date(session.startsAt);
  const when = `${shortDayIn(at, zone)} ${dateIn(at, zone).slice(-4)}, ${timeWithZone(at, zone)}`;
  const text = [`I would like to move my class on ${when}.`, `Times that suit me: ${preferred}`, note ? `Note: ${note}` : null].filter(Boolean).join("\n\n");
  const op: FamilyOpBody = { k: "parent.message", familyId: w.familyId, subject: `Reschedule request: ${when}`, text, studentId: null, file: null };
  const done = await run(op, w.actor);
  if (!done.ok) return done.state;
  redirect(`/s/messages/th-p-${done.id}?sent=1`);
}

/** Considered feedback for our team (spec §7D.3 Feedback): it shows on the admin's Feedback page. */
export async function sendFeedback(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const w = await who("s");
  const a = attachment(form);
  if ("error" in a) return a.error;
  const op: FamilyOpBody = { k: "learner.feedback", familyId: w.familyId, studentId: w.viewer.studentId ?? "", text: s(form, "text", 2100), file: a.file };
  const done = await run(op, w.actor);
  return done.ok ? { status: "ok", message: "Thank you. Your feedback is with our team.", at: Date.now() } : done.state;
}

/**
 * The Friday answer. Works signed out: the family comes from the signed link
 * (14 days) or, when signed in as a parent, from the session. Never from the
 * URL or a form field.
 */
export async function confirmWeek(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  await connection();
  if (!portalEnabled()) return fail("This page is not available.");
  const week = s(form, "week", 10);
  const token = s(form, "t", 1024);
  let familyId: string | null = null;
  const secret = linkSecret();
  if (token && secret) {
    const check = await verifyLink(token, "week-confirm", secret, Date.now(), week);
    if (!check.ok) return fail(check.reason === "expired" ? "This link has expired. Sign in to answer, or message our team." : "This link is not valid. Sign in to answer, or message our team.");
    familyId = check.claims.f;
  } else {
    const viewer = await getViewer();
    if (viewer?.roles.includes("parent")) familyId = viewer.familyId;
  }
  if (!familyId) return fail("Please sign in to answer for this week.");
  const ok = form.get("answer") === "yes";
  const family = await getData().people.family(familyId);
  const done = await run({ k: "parent.confirm", familyId, week, ok, comment: s(form, "comment", 1100) }, { name: family?.guardianName ?? "Family", familyId, role: "parent", studentId: null });
  if (!done.ok) return done.state;
  // The page itself now shows the thank-you (and the link into the portal): a fresh page, announced by the router.
  redirect(`/p/confirm/${encodeURIComponent(week)}${token ? `?t=${encodeURIComponent(token)}` : ""}`);
}

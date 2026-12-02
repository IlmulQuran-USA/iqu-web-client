"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getData } from "@/data";
import type { FamilyOpBody, FamilyProfile, NotifyChannel, NotifyEvent } from "@/data/contracts/family";
import { getViewer, requireArea } from "@/lib/auth/viewer";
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
  if (k === "parent.message") return /subject/i.test(message) ? "subject" : /children/i.test(message) ? "studentId" : "text";
  if (k === "parent.reply") return "text";
  if (k === "parent.profile") return /name/i.test(message) ? "guardianName" : /phone/i.test(message) ? "phone" : /zone/i.test(message) ? "zone" : undefined;
  if (k === "parent.confirm") return /wrong|note/i.test(message) ? "comment" : undefined;
  return undefined;
}

async function run(op: FamilyOpBody, actorName: string, familyId: string): Promise<{ ok: true; id: string } | { ok: false; state: FamilyActionState }> {
  const result = await getData().family.apply(op, { name: actorName, familyId });
  if (!result.ok) {
    const field = fieldOf(op.k, result.error);
    return { ok: false, state: fail(result.error, field ? { [field]: result.error } : undefined) };
  }
  revalidatePath("/p", "layout");
  revalidatePath("/a", "layout");
  return { ok: true, id: result.id };
}

/** A new message to our team (optionally about one child). On success it opens the conversation. */
export async function sendMessage(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const viewer = await requireArea("p");
  const op: FamilyOpBody = { k: "parent.message", familyId: viewer.familyId ?? "", subject: s(form, "subject", 200), text: s(form, "text", 2100), studentId: s(form, "studentId", 40) || null };
  const done = await run(op, viewer.name, viewer.familyId ?? "");
  if (!done.ok) return done.state;
  redirect(`/p/messages/th-p-${done.id}?sent=1`);
}

export async function sendReply(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const viewer = await requireArea("p");
  const op: FamilyOpBody = { k: "parent.reply", familyId: viewer.familyId ?? "", threadId: s(form, "threadId", 80), text: s(form, "text", 2100) };
  const done = await run(op, viewer.name, viewer.familyId ?? "");
  return done.ok ? { status: "ok", message: getData().mode === "mock" ? "Reply sent to our team. Preview: nothing was emailed." : "Reply sent to our team.", at: Date.now() } : done.state;
}

const EVENTS: NotifyEvent[] = ["class_change", "missed_class", "payment", "report", "message"];
const CHANNELS: NotifyChannel[] = ["email", "inApp"];

export async function saveProfile(_prev: FamilyActionState, form: FormData): Promise<FamilyActionState> {
  const viewer = await requireArea("p");
  const notify = Object.fromEntries(EVENTS.map((e) => [e, Object.fromEntries(CHANNELS.map((c) => [c, form.get(`notify.${e}.${c}`) === "on"]))])) as FamilyProfile["notify"];
  const op: FamilyOpBody = { k: "parent.profile", familyId: viewer.familyId ?? "", guardianName: s(form, "guardianName", 160), phone: s(form, "phone", 40), zone: s(form, "zone", 64), notify };
  const done = await run(op, viewer.name, viewer.familyId ?? "");
  return done.ok ? { status: "ok", message: "Saved. Times across your portal now show in this time zone.", at: Date.now() } : done.state;
}

/** Marks every unread notice read (the ids come from the family's own view, never from the form). */
export async function markAllRead(): Promise<FamilyActionState> {
  const viewer = await requireArea("p");
  const view = await getData().family.view(viewer.familyId ?? "");
  const unread = view?.notices.filter((n) => !n.read).map((n) => n.id) ?? [];
  if (!unread.length) return { status: "ok", message: "Everything is already read.", at: Date.now() };
  const done = await run({ k: "parent.read", familyId: viewer.familyId ?? "", noticeIds: unread }, viewer.name, viewer.familyId ?? "");
  return done.ok ? { status: "ok", message: "All notifications marked as read.", at: Date.now() } : done.state;
}

/** Notices seen on the page they point to (a conversation once opened). Only ids from the family's own view are kept. */
export async function markSeen(ids: string[]): Promise<void> {
  const viewer = await requireArea("p");
  const view = await getData().family.view(viewer.familyId ?? "");
  const unread = new Set(view?.notices.filter((n) => !n.read).map((n) => n.id) ?? []);
  const noticeIds = ids.filter((id) => unread.has(id)).slice(0, 50);
  if (noticeIds.length) await run({ k: "parent.read", familyId: viewer.familyId ?? "", noticeIds }, viewer.name, viewer.familyId ?? "");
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
  const done = await run({ k: "parent.confirm", familyId, week, ok, comment: s(form, "comment", 1100) }, family?.guardianName ?? "Family", familyId);
  if (!done.ok) return done.state;
  // The page itself now shows the thank-you (and the link into the portal): a fresh page, announced by the router.
  redirect(`/p/confirm/${encodeURIComponent(week)}${token ? `?t=${encodeURIComponent(token)}` : ""}`);
}

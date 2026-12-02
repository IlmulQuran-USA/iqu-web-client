"use server";

import { getData } from "@/data";
import { timeWithZone } from "@/components/portal/format";
import { getViewer } from "@/lib/auth/viewer";
import { decideJoin, previewJoinState } from "@/lib/family/join";

/*
 * "Join class" (portal Batch 4; spec §7D.3 JoinClassButton): the meeting
 * link is handed out here, at the moment of the press, and only for the
 * person's own class inside its join window (10 minutes before the start to
 * 30 minutes after the end: src/lib/family/join.ts). The class is looked up
 * in the person's own view: an adult learner's own classes, a parent's
 * children's, or a teacher's own classes with their students (Batch 5).
 * Nothing else can ask. On the preview there are no real
 * meetings: the answer is "this step is being set up", and nothing opens.
 */

export type JoinResult = { status: "open"; url: string } | { status: "setup" } | { status: "error"; message: string };

export async function joinClass(sessionId: string, previewState: string | null = null): Promise<JoinResult> {
  const viewer = await getViewer();
  if (!viewer) return { status: "error", message: "Please sign in again to join your class." };
  const data = getData();
  // A teacher (Batch 5): only a class in their own view (their students, with them), in short plain words.
  if (viewer.roles.includes("teacher") && viewer.teacherId) {
    const now = Date.now();
    const mine = await data.teaching.view(viewer.teacherId, new Date(now - 2 * 86_400_000), new Date(now + 8 * 86_400_000));
    if (!mine) return { status: "error", message: "This class is not on your schedule." };
    const forced = previewJoinState(previewState ?? undefined, data.mode === "mock");
    const decision = decideJoin(mine.classes, sessionId, now, forced);
    if (!decision.ok) {
      if (decision.reason === "too-early" && decision.opensAt) return { status: "error", message: `Join opens at ${timeWithZone(decision.opensAt, mine.teacher.zone)}. That is 10 minutes before the class.` };
      if (decision.reason === "ended") return { status: "error", message: "This class has ended." };
      return { status: "error", message: "This class is not on your schedule." };
    }
    if (data.mode === "mock") return { status: "setup" };
    const url = await data.schedule.meetingLink(sessionId);
    return url ? { status: "open", url } : { status: "error", message: "The class link is not ready. Please tell the admin team." };
  }
  const view =
    viewer.roles.includes("student") && viewer.studentId
      ? await data.family.learner(viewer.studentId)
      : viewer.roles.includes("parent") && viewer.familyId
        ? await data.family.view(viewer.familyId)
        : null;
  if (!view) return { status: "error", message: "This class is not on your schedule." };
  // The preview's ?join= state only ever applies to mock data.
  const forced = previewJoinState(previewState ?? undefined, data.mode === "mock");
  const decision = decideJoin(view.sessions, sessionId, Date.now(), forced);
  if (!decision.ok) {
    if (decision.reason === "too-early" && decision.opensAt) return { status: "error", message: `Join opens at ${timeWithZone(decision.opensAt, view.profile.zone)}, 10 minutes before the class.` };
    if (decision.reason === "ended") return { status: "error", message: "This class has ended." };
    return { status: "error", message: "This class is not on your schedule." };
  }
  if (data.mode === "mock") return { status: "setup" };
  const url = await data.schedule.meetingLink(sessionId);
  return url ? { status: "open", url } : { status: "error", message: "The class link isn’t ready. Call or WhatsApp us and we will help you join." };
}

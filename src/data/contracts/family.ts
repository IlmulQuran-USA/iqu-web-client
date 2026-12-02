import type { Thread } from "./admin.ts";
import type { BillingAccount } from "./billing.ts";
import type { Family, Student, Teacher } from "./people.ts";
import type { ClassSession } from "./schedule.ts";

/*
 * The family's own view (portal Batch 3; spec §7D.4). Everything a parent
 * may see, for their own family only: their children, those children's
 * teachers and classes, their billing, their messages with the team, their
 * notices, their profile and the weekly confirmations. The adapter takes the
 * family id from the signed-in account, never from the URL, so one family
 * can never read another's data (role guard tests: src/data/family.test.ts).
 * Parents see each class's status and length, never the exact minutes
 * (owner answer 8): sessions here carry no overlap.
 */

/** A class as a parent sees it: status and scheduled length; no Zoom minutes. */
export type FamilySession = Omit<ClassSession, "overlapMinutes">;

export type NotifyEvent = "class_change" | "missed_class" | "payment" | "report" | "message";
export type NotifyChannel = "email" | "inApp";

export type FamilyProfile = {
  familyId: string;
  guardianName: string;
  email: string;
  phone: string;
  /** IANA zone every time on the family's screens is shown in. */
  zone: string;
  notify: Record<NotifyEvent, Record<NotifyChannel, boolean>>;
};

export type Notice = { id: string; at: string; kind: NotifyEvent; title: string; text: string; href: string | null; read: boolean };

/** The Friday "were this week's classes right?" check (spec §7D.4), answered from a signed link without signing in. */
export type WeekConfirmation = {
  /** "2026-W48". */
  week: string;
  familyId: string;
  /** Monday of that week, YYYY-MM-DD, in the family's zone. */
  from: string;
  to: string;
  /** Per child: classes scheduled, held, and the class length (never the Zoom minutes; owner answer 8). */
  classes: { studentId: string; firstName: string; held: number; scheduled: number; classLength: number }[];
  answer: { at: string; ok: boolean; comment: string | null } | null;
};

export type FamilyView = {
  now: string;
  profile: FamilyProfile;
  family: Family;
  children: Student[];
  /** Only the teachers who teach these children. */
  teachers: Pick<Teacher, "id" | "name" | "gender">[];
  sessions: FamilySession[];
  billing: BillingAccount | null;
  threads: Thread[];
  notices: Notice[];
  confirmations: WeekConfirmation[];
};

/** What a parent can change (each validated as their own family's, src/lib/family/ops.ts). */
export type FamilyOpBody =
  | { k: "parent.message"; familyId: string; subject: string; text: string; studentId: string | null }
  | { k: "parent.reply"; familyId: string; threadId: string; text: string }
  | { k: "parent.profile"; familyId: string; guardianName: string; phone: string; zone: string; notify: FamilyProfile["notify"] }
  | { k: "parent.read"; familyId: string; noticeIds: string[] }
  | { k: "parent.confirm"; familyId: string; week: string; ok: boolean; comment: string };

export interface FamilyRepo {
  /** The signed-in family's view; null when the family does not exist. */
  view(familyId: string): Promise<FamilyView | null>;
  /** On success, the op's id (a new message's thread is "th-p-<id>"). */
  apply(op: FamilyOpBody, actor: { name: string; familyId: string | null }): Promise<{ ok: true; id: string } | { ok: false; error: string }>;
  /** The week a signed confirmation link is for (no sign-in): only that week's summary. */
  confirmation(familyId: string, week: string): Promise<WeekConfirmation | null>;
}

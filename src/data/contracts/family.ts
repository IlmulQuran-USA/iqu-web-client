import type { Thread } from "./admin.ts";
import type { BillingAccount } from "./billing.ts";
import type { Family, Student, Teacher } from "./people.ts";
import type { AttendanceStatus, ClassSession } from "./schedule.ts";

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

/**
 * A file attached to a message, a homework answer or feedback (portal Batch 4). The portal keeps only its
 * name, size and type; on the preview the file never leaves the browser (rules: src/lib/family/attachments.ts).
 * LIVE CONTRACT (not built): the browser uploads the file straight to private object storage (a private
 * Vercel Blob store, key attachments/{familyId}/{yyyy-mm}/{uuid}) with a one-time upload token from the
 * server, after the same type and size check; the op then carries the stored key as well, and our team opens
 * the file through a short-lived signed link. Nothing is public and nothing is emailed as an attachment.
 */
export type Attachment = { name: string; size: number; type: string };

/**
 * Homework handed in: by an adult learner for herself (Batch 4), or by a parent for one of their own
 * children, who have no login of their own (owner, 2 Dec 2026). It goes to our team, like a message (answer
 * 7), never to a teacher inbox. Live contract: the same write path as a parent message (one row in the
 * messages store, kind "homework", with the family, the student, the homework id and who handed it in; its
 * file follows the Attachment contract above). The admin reads it in the inbox (/a/messages) and on the
 * family's admin page (/a/billing/families/[id]), labelled "Handed in by <name>". Teachers keep Telegram and
 * Sheets (answer 6) and get no copy from the portal.
 */
export type HomeworkSubmission = {
  id: string;
  familyId: string;
  studentId: string;
  homeworkId: string;
  at: string;
  text: string;
  file: Attachment | null;
  /** Who handed it in: the adult learner herself, or the parent on the child's behalf (their account name). */
  by: { role: "student" | "parent"; name: string };
};

/** A class as a parent sees it: status and scheduled length; no Zoom minutes. */
export type FamilySession = Omit<ClassSession, "overlapMinutes" | "presence">;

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
  /** The family's time zone, for the per-class rows. */
  zone: string;
  /**
   * Per child: classes scheduled, held, and the class length, and each class with its start and its status
   * (W-PAR-03.2; parity audit, 3 Dec 2026). Never the Zoom minutes (owner answer 8).
   */
  classes: {
    studentId: string;
    firstName: string;
    held: number;
    scheduled: number;
    classLength: number;
    sessions: { id: string; startsAt: string; status: AttendanceStatus | null }[];
  }[];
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
  /** Homework handed in for these children (by the parent, or an adult learner for herself). */
  submissions: HomeworkSubmission[];
};

/**
 * An adult learner's own view (portal Batch 4; owner rule 3: the student role is for adult learners). Her
 * own billing account is a family of one, so this is that family's slice cut down to her own student
 * record: her classes (status and length, never the Zoom minutes, as for parents: owner answer 8), her
 * teacher, her billing, her messages with our team, her notices and the homework she handed in. No weekly
 * confirmations (a parent's check, spec §7D.4). The student id comes from the session, never from the URL.
 */
export type LearnerView = FamilyView & { student: Student };

/** What a parent can change (each validated as their own family's, src/lib/family/ops.ts). */
export type FamilyOpBody =
  | { k: "parent.message"; familyId: string; subject: string; text: string; studentId: string | null; file?: Attachment | null }
  | { k: "parent.reply"; familyId: string; threadId: string; text: string; file?: Attachment | null }
  | { k: "parent.profile"; familyId: string; guardianName: string; phone: string; zone: string; notify: FamilyProfile["notify"] }
  | { k: "parent.read"; familyId: string; noticeIds: string[] }
  | { k: "parent.confirm"; familyId: string; week: string; ok: boolean; comment: string }
  // A parent hands in homework for one of their own children (owner, 2 Dec 2026: children have no login).
  | { k: "parent.homework"; familyId: string; studentId: string; homeworkId: string; text: string; file: Attachment | null }
  // An adult learner's own (Batch 4): homework handed in, and feedback for our team (the admin's Feedback page).
  | { k: "learner.homework"; familyId: string; studentId: string; homeworkId: string; text: string; file: Attachment | null }
  | { k: "learner.feedback"; familyId: string; studentId: string; text: string; file: Attachment | null };

/** Who is acting: the account holder of the family (a parent, or an adult learner), from the session. */
export type FamilyActor = { name: string; familyId: string | null; role?: "parent" | "student"; studentId?: string | null };

export interface FamilyRepo {
  /** The signed-in family's view; null when the family does not exist. */
  view(familyId: string): Promise<FamilyView | null>;
  /** On success, the op's id (a new message's thread is "th-p-<id>"). */
  apply(op: FamilyOpBody, actor: FamilyActor): Promise<{ ok: true; id: string } | { ok: false; error: string }>;
  /** An adult learner's own view, by the student id in her session; null when it does not exist or is not an adult learner's. */
  learner(studentId: string): Promise<LearnerView | null>;
  /** The week a signed confirmation link is for (no sign-in): only that week's summary. */
  confirmation(familyId: string, week: string): Promise<WeekConfirmation | null>;
}

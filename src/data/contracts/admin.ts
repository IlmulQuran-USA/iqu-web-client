import type { CourseId } from "../../content/pricing.ts";
import type { Role } from "../../lib/auth/session.ts";
import type { BillingAccount, Fund, HelpLevel } from "./billing.ts";
import type { Family, Student, Teacher } from "./people.ts";
import type { RegistrationProgram, RegistrationStatus } from "./registrations.ts";
import type { Attachment, FamilyProfile, HomeworkSubmission, WeekConfirmation } from "./family.ts";
import type { ClassSession } from "./schedule.ts";

/*
 * The admin's view of everything (portal Batch 2; plan
 * frontend-portal-admin-plan.md §4.5 and the live-plugin parity table §5).
 * One snapshot per request: the data set plus the changes this admin made
 * in the session (the mock persists them for the signed-in session, owner
 * answer 1; the live adapter writes them to Neon and Stripe). Money in
 * integer cents; instants in ISO 8601 UTC; months as "2026-11".
 */

export type ReviewReasonCode =
  | "location"
  | "help"
  | "aid_request"
  | "existing_student"
  | "existing_unknown"
  | "sibling"
  | "payment_setup"
  | "card_country"
  | "amount"
  | "coupon_used_up";

export type ReviewReason = {
  id: string;
  reason: ReviewReasonCode;
  /** e.g. "phone", "ip", "residence" for a location reason. */
  detail: string | null;
  openedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  note: string | null;
};

export type RegistrationRecord = {
  reference: string;
  studentId: string | null;
  familyId: string | null;
  program: RegistrationProgram;
  status: RegistrationStatus;
  createdVia: "public" | "admin" | "import";
  createdAt: string;
  firstName: string;
  lastName: string;
  dob: string | null;
  age: number | null;
  guardianName: string | null;
  email: string;
  whatsapp: string;
  countryRes: string;
  countryOrigin: string | null;
  /** Two letters, from Vercel at submit; never an IP address (D6). */
  ipCountry: string | null;
  languages: string[];
  quranLevel: string | null;
  teacherPref: "male" | "female" | "no_preference" | null;
  /** null: course missing (legacy record) or a program without one. */
  courseId: CourseId | null;
  daysPerWeek: number;
  preferredDays: string[];
  /** The family's availability window and zone (IANA). */
  window: { from: string; to: string; zone: string } | null;
  sessionMinutes: number | null;
  referral: string | null;
  consents: { terms: string | null; timing: string | null; marketing: boolean };
  /** null = not asked (legacy). */
  existingStudent: boolean | null;
  helpRequest: { level: HelpLevel; note: string | null } | null;
  agreedFeeCents: number | null;
  /** Required for any reduction (live rule); null on a reduction = the ledger warns. */
  agreedFeeFund: Fund | null;
  /** The month from which the current fund applies ("2026-12"); earlier months keep their own fund. */
  fundFrom: string | null;
  couponCode: string | null;
  reviewReasons: ReviewReason[];
  adminNote: string;
  archived: boolean;
  leftAt: string | null;
  /** Summer only. */
  summer: { admission: "standard" | "complimentary" | "flexible"; feeCents: number; paidCents: number; method: string | null; paymentStatus: "paid" | "unpaid" | "cancelled" } | null;
  /** "Create the class": teacher, Zoom link (manual paste or created), meeting id, and the Zoom account that hosts it (spec §7D.6 classes table "host account"). */
  classSetup: { teacherId: string; zoomUrl: string; meetingId: string | null; host: string | null; days: string[]; time: string; zone: string } | null;
};

/**
 * One account in the organisation's Zoom pool (spec §7D.6 Settings "Zoom account and licence pool"). `licensed` is
 * whether the account carries a paid licence, so it can host classes longer than 40 minutes; `connected` is whether
 * the Zoom API and webhooks are connected for it. Both are sample values until the Zoom restructure (spec §8 item 18).
 */
export type ZoomAccount = { id: string; licensed: boolean; connected: boolean };

export type FamilyEvent = { at: string; text: string };

export type FamilyAdmin = {
  familyId: string;
  /** When the payment link was last emailed / marked sent on WhatsApp. */
  linkEmailedAt: string | null;
  linkWhatsappAt: string | null;
  linkOutdated: boolean;
  /** The live plugin's billing alerts (Mark as reviewed). */
  alerts: { id: string; kind: "amount_mismatch" | "two_subscriptions"; reviewed: boolean }[];
  /** Last Stripe events in plain words (newest first). */
  events: FamilyEvent[];
};

export type Coupon = {
  /** {SHORT}-{YYMMDD}-{RAND6}-{VALUE}: six random characters, as the live plugin (not four). */
  code: string;
  occasion: string;
  description: string;
  courseKey: string | "ALL";
  type: "percent" | "fixed";
  /** Percent (1–100) or cents. */
  value: number;
  expiresOn: string;
  maxUses: number;
  used: number;
  status: "active" | "disabled";
  createdAt: string;
};

export type LedgerRow = {
  month: string;
  reference: string;
  studentName: string;
  kind: Fund;
  reason: "coupon" | "special_plan" | "agreed_fee" | "admin_discount";
  amountCents: number;
};

export type Donation = {
  id: string;
  at: string;
  donor: string;
  email: string;
  org: string | null;
  tribute: string | null;
  amountCents: number;
  refundedCents: number;
  campaign: string;
  method: "card" | "ach" | "apple_pay" | "google_pay";
  recurring: "monthly" | "yearly" | null;
  status: "succeeded" | "refunded" | "partial" | "disputed" | "pending" | "failed";
  receiptUrl: string;
};

export type Payout = {
  id: string;
  arrival: string;
  amountCents: number;
  status: "paid" | "in_transit" | "failed";
  bank: string;
  /**
   * One balance line each. `customer` is the Stripe customer id when the line has one: with no IQU family behind it
   * (family null), the page shows "Not in IQU" and the id (live P9), so a payment from outside IQU is not missed.
   */
  lines: { family: string | null; customer?: string | null; students: string; type: "tuition" | "summer" | "refund" | "other"; grossCents: number; feeCents: number; refundCents: number }[];
};

/** "Not in IQU": a Stripe customer with no IQU family (live IQU_Billing_Payouts). */
export const notInIqu = (l: Payout["lines"][number]) => !l.family && Boolean(l.customer);

export type WaitlistEntry = { id: string; name: string; email: string; country: string; countryName: string; program: "monthly" | "weekend" | "summer"; source: string; joinedAt: string };

export type TeacherApplication = {
  id: string;
  name: string;
  email: string;
  whatsapp: string;
  country: string;
  gender: "male" | "female";
  courses: string[];
  languages: string[];
  experience: string;
  submittedAt: string;
  status: "new" | "contacted" | "closed";
};

export type Feedback = { id: string; from: "student" | "teacher"; name: string; at: string; text: string; attachment: string | null; note: string };

export type Thread = {
  id: string;
  familyId: string;
  subject: string;
  /**
   * "parent": the account holder's side (a parent, or an adult learner on her own account); "admin": our team.
   * An attachment is its name, size and type only (portal Batch 4): where the file itself is kept is the live contract's job.
   */
  messages: { id: string; from: "parent" | "admin"; name: string; at: string; text: string; attachment?: Attachment | null }[];
  /** Read by the admin up to this message id. */
  readUpTo: string | null;
};

export type Flag = {
  id: string;
  kind: "no_show" | "not_held" | "absences" | "problem" | "licence";
  title: string;
  who: string;
  at: string;
  action: string;
  resolved: boolean;
};

export type AuditEntry = {
  id: string;
  at: string;
  actor: string;
  actorRoles: Role[];
  action: string;
  entity: string;
  entityId: string;
  amountCents: number | null;
  reason: string | null;
  before: string | null;
  after: string | null;
};

export type AdminSettings = {
  countryCheck: "off" | "monitor" | "enforce";
  freePaymentStep: boolean;
  summerFeeCents: number;
  summerSupportedCents: number;
  /** K1: always the 1st; shown read-only (owner answer 12). */
  billingDay: 1;
  receiptsBy: "stripe" | "iqu";
  zelleEndDate: string | null;
  thresholds: { presentPercent: number; partialPercent: number; noShowAlertMinutes: number };
  /** The Home hero (PRODUCT decision 5): layout concept and words; limits as src/content/home-hero.ts. */
  homeHero: { concept: "A" | "B" | "C"; headline: string; subhead: string };
  lastDonationSync: string;
};

export type AdminSnapshot = {
  /** "Now", ISO. */
  now: string;
  /** Today in Central Time, YYYY-MM-DD. */
  anchor: string;
  registrations: RegistrationRecord[];
  families: Family[];
  students: Student[];
  teachers: (Teacher & { zoomAccount: string | null })[];
  zoomAccounts: ZoomAccount[];
  billing: BillingAccount[];
  familyAdmin: FamilyAdmin[];
  coupons: Coupon[];
  ledger: LedgerRow[];
  donations: Donation[];
  payouts: Payout[];
  waitlist: WaitlistEntry[];
  applications: TeacherApplication[];
  feedback: Feedback[];
  threads: Thread[];
  flags: Flag[];
  audit: AuditEntry[];
  settings: AdminSettings;
  sessions: ClassSession[];
  /** Batch 3: each family's own profile (name, phone, zone, notices), the notices they have read, and the weekly confirmations. */
  profiles: FamilyProfile[];
  noticesRead: Record<string, string[]>;
  confirmations: WeekConfirmation[];
  /** Batch 4: homework an adult learner handed in (text and the file's name only). */
  homework: HomeworkSubmission[];
};

import type { DataSource } from "../contracts/index.ts";

/*
 * The live adapter (SERVER ONLY). Each repository is the contract in
 * src/data/contracts, implemented later over (plan frontend-portal-admin-plan.md §1.2):
 *   people        Clerk users (roles in publicMetadata) + Neon families,
 *                 registrations and a new teachers table
 *   schedule      new classes / class_sessions / zoom_events tables, fed by the
 *                 Zoom webhook (spec §7D.8); thresholds from settings
 *   billing       Neon families, family_members, payments, arrears (they
 *                 exist: src/db/schema.ts) + Stripe reads
 *   registrations Neon registrations + review_reasons (exist)
 *   enrollment    submitEnrollmentCore (src/lib/server/enroll/submit.ts),
 *                 already live behind enrollConfig()
 * Until a repository is written it throws, so nothing silently shows
 * empty data: PORTAL_DATA=live is only set when every page it serves is
 * connected.
 */

function notConnected(domain: string): never {
  throw new Error(`The live ${domain} adapter is not connected yet (src/data/live). Keep PORTAL_DATA=mock on dev.`);
}

export function createLiveSource(): DataSource {
  const missing = (domain: string) =>
    new Proxy({}, { get: (_t, prop) => (prop === "then" ? undefined : () => notConnected(`${domain}.${String(prop)}`)) });
  return {
    mode: "live",
    people: missing("people") as DataSource["people"],
    schedule: missing("schedule") as DataSource["schedule"],
    billing: missing("billing") as DataSource["billing"],
    registrations: missing("registrations") as DataSource["registrations"],
    enrollment: missing("enrollment") as DataSource["enrollment"],
    // Admin (Batch 2): every op becomes a Neon write (and a Stripe call for money), with the same validateOp rules and an audit_log row.
    admin: missing("admin") as DataSource["admin"],
    // Family (Batch 3): the same one-family slice over Neon (families, family_members, payments, arrears, message_threads,
    // notifications, weekly_confirmations), with the family id taken from the Clerk session, never from the URL.
    // Batch 4: family.learner(studentId) is the same slice cut to the adult learner's own student record (her student id from
    // the Clerk session); schedule.meetingLink(sessionId) reads the Zoom join URL from class_sessions, asked only by the Join
    // action inside the join window (src/lib/family/join.ts). Attachments upload to a private Vercel Blob store first
    // (attachments/{familyId}/{yyyy-mm}/{uuid}, one-time client upload token); the row keeps the key, the team opens it through
    // a short-lived signed link, never a public URL, never emailed (src/data/contracts/family.ts Attachment).
    // Handed-in homework (owner, 2 Dec 2026), by an adult learner or by a parent for their own child (children have no
    // login), is written like a parent message (message_threads, kind "homework", with who handed it in) and read by the
    // admin inbox and the family's admin page; no teacher copy (src/data/contracts/family.ts HomeworkSubmission).
    family: missing("family") as DataSource["family"],
    progress: {
      forStudent: () => {
        // SOURCE PENDING (owner question, 27 Nov 2026): teachers keep Telegram and Sheets and fill no class record in the portal
        // (answer 6). Progress may come from the /classformat posts, the per-teacher Sheets, or admin entry: not decided.
        throw new Error("Progress source pending: the owner has not decided where Sabaq/Sabqi/Manzil, remarks and homework come from (src/data/contracts/progress.ts).");
      },
    },
    // Teaching (Batch 5): students WHERE teacher_id = the Clerk session's teacher and status = active, joined to
    // registrations.quran_level; class_sessions for those students with that teacher, without the Zoom minutes. The teacher
    // id is taken from the session, never from the URL. Telegram + Sheets stay the teachers' system of record (answer 6).
    teaching: missing("teaching") as DataSource["teaching"],
  };
}

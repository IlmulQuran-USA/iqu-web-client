import type { Actor, Op, OpBody } from "../../lib/admin/ops.ts";
import type { AdminSnapshot } from "./admin.ts";
import type { BillingRepo } from "./billing.ts";
import type { FamilyRepo } from "./family.ts";
import type { ProgressRepo } from "./progress.ts";
import type { PeopleRepo } from "./people.ts";
import type { EnrollmentWriter, RegistrationsRepo } from "./registrations.ts";
import type { ScheduleRepo } from "./schedule.ts";
import type { TeachingRepo } from "./teaching.ts";

/*
 * The one data interface every portal page reads (plan
 * frontend-portal-admin-plan.md §1). Two adapters implement it:
 *   mock  src/data/mock: invented, deterministic, anchored to today
 *   live  src/data/live: Neon (Drizzle), Stripe, Clerk, Zoom (later)
 * Pages import only this interface (through src/data/index.ts), never an
 * adapter. Each later batch adds its domains here (messages, homework,
 * coupons, ledger, donations, …) with the same pattern.
 */

/**
 * The admin (Batch 2): one snapshot of everything the admin sees, and one
 * way to change it. Every change is an op (src/lib/admin/ops.ts), validated
 * by the same rules in both adapters and logged in the audit trail.
 */
export interface AdminRepo {
  snapshot(): Promise<AdminSnapshot>;
  apply(op: OpBody, actor: Actor): Promise<{ ok: true; op: Op } | { ok: false; error: string }>;
}

/** Where the mock keeps the session's changes (cookies on dev; memory in tests). The live adapter has none. */
export interface OpStore {
  read(): Promise<Op[]>;
  /** true, or why it could not be kept. */
  append(op: Op): Promise<true | string>;
}

export type DataSource = {
  mode: "mock" | "live";
  people: PeopleRepo;
  schedule: ScheduleRepo;
  billing: BillingRepo;
  registrations: RegistrationsRepo;
  enrollment: EnrollmentWriter;
  admin: AdminRepo;
  /** The signed-in family's own view and changes (Batch 3; src/data/contracts/family.ts). */
  family: FamilyRepo;
  /** Sabaq / Sabqi / Manzil, remarks, homework, reports. SOURCE PENDING: src/data/contracts/progress.ts. */
  progress: ProgressRepo;
  /** The signed-in teacher's own schedule and students (Batch 5; src/data/contracts/teaching.ts). */
  teaching: TeachingRepo;
};

export * from "./admin.ts";
export * from "./billing.ts";
export * from "./family.ts";
export * from "./people.ts";
export * from "./progress.ts";
export * from "./registrations.ts";
export * from "./schedule.ts";
export * from "./teaching.ts";

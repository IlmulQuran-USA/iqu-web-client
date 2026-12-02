import type { Family } from "../../data/contracts/people.ts";
import type { FamilyProfile } from "../../data/contracts/family.ts";

/*
 * "Enroll another child" from the family portal (portal Batch 3). /enroll
 * already carries a family's details into a sibling's form through its
 * device seed (src/lib/enroll/keys.ts SEED_KEY, read once by EnrollFlow), so
 * the portal writes that same seed and opens /enroll: nothing in /enroll
 * changes and its first load stays as it is. The seed holds only the
 * guardian's own details, never a child's. On submit, the mock adapter sees
 * the family's email and routes the new child to the team's review as a
 * sibling, who joins the one family billing account (no sibling discount,
 * PRODUCT decision 2).
 */

/*
 * /enroll's own storage keys (src/lib/enroll/keys.ts), repeated here on
 * purpose: importing that module from the portal makes the bundler split it
 * out of /enroll's flow chunk, which costs /enroll about 1 KB of its 180 KB
 * budget. src/lib/family/family.test.ts fails if the two ever differ.
 */
export const ENROLL_SEED_KEY = "iqu-enroll-seed";
export const ENROLL_MONTHLY_DRAFT_KEY = "iqu-enroll:monthly";

export type SiblingSeed = {
  guardianName: string;
  email: string;
  phoneCountry: "US" | "CA" | "OTHER";
  phone: string;
  residence: string;
  timeZone: string;
  who: "child";
};

/** The seed for a sibling of this family, in the shape /enroll's draft takes. */
export function siblingSeed(family: Pick<Family, "email" | "country">, profile: Pick<FamilyProfile, "guardianName" | "phone" | "zone">): SiblingSeed {
  const digits = profile.phone.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  const northAmerican = /^[2-9]\d{2}[2-9]\d{6}$/.test(national);
  return {
    guardianName: profile.guardianName.trim(),
    email: family.email,
    phoneCountry: northAmerican ? family.country : "OTHER",
    phone: northAmerican ? `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}` : profile.phone.trim(),
    residence: family.country,
    timeZone: profile.zone,
    who: "child",
  };
}

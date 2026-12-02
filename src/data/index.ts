import { cookieOpStore } from "../lib/admin/op-store.ts";
import { portalData } from "../lib/site-env.ts";
import type { DataSource, OpStore } from "./contracts/index.ts";
import { createLiveSource } from "./live/index.ts";
import { createMockSource } from "./mock/index.ts";

/*
 * The one entry point to portal data (SERVER ONLY; plan
 * frontend-portal-admin-plan.md §1). PORTAL_DATA picks the adapter
 * (src/lib/site-env.ts portalData): mock on dev, live once connected, and
 * nothing at all on a site where the portal is off.
 *
 * Fences (src/data/fences.test.ts + eslint no-restricted-imports):
 *   - pages and components import @/data or @/data/contracts, never an adapter;
 *   - public pages never import @/data at all. The one exception is the
 *     /enroll server action, which writes through `enrollment` (no data is read
 *     back onto a public page).
 */

let mock: DataSource | null = null;
let live: DataSource | null = null;

export function getData(env: Record<string, string | undefined> = process.env): DataSource {
  const mode = portalData(env);
  if (mode === "mock") return (mock ??= createMockSource(() => new Date(), cookieOpStore));
  if (mode === "live") return (live ??= createLiveSource());
  throw new Error("The portal is off on this site (PORTAL_DATA).");
}

/** The same data with the session's changes read from another store: the proxy passes the request's cookies (src/lib/admin/op-store.ts requestOpStore). */
export function getDataWith(store: OpStore, env: Record<string, string | undefined> = process.env): DataSource {
  const mode = portalData(env);
  if (mode === "mock") return createMockSource(() => new Date(), store);
  return getData(env);
}

export type * from "./contracts/index.ts";

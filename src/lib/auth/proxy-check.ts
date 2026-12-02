import { getDataWith } from "../../data/index.ts";
import type { Account } from "../../data/contracts/people.ts";
import { requestOpStore } from "../admin/op-store.ts";
import { confirmWeekShape, detailExists, isDetailPath } from "./exists.ts";

/*
 * The proxy's real-404 check for portal detail pages (src/lib/auth/exists.ts
 * says why). It reads the same data the page would, with this session's own
 * changes from the request's cookies (a conversation started a minute ago
 * exists). Any failure (the live adapter not connected yet, a data error)
 * answers "not missing": the page then decides, as before.
 */

export type ProxyWho = { sub: string } | { account: Account };

export async function portalRecordMissing(pathname: string, cookie: (name: string) => string | undefined, who: ProxyWho | null): Promise<boolean> {
  if (!isDetailPath(pathname)) return false;
  const shape = confirmWeekShape(pathname);
  if (shape !== null) return !shape;
  if (!who) return false;
  try {
    const data = getDataWith(requestOpStore(cookie));
    const account = "account" in who ? who.account : await data.people.account(who.sub);
    if (!account) return false;
    return (await detailExists(pathname, account, data)) === false;
  } catch {
    return false;
  }
}

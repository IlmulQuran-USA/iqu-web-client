import { cookies } from "next/headers";
import type { OpStore } from "../../data/contracts/index.ts";
import { previewPassword } from "../site-env.ts";
import { decodeOps, deliveredOnly, encodeOps } from "./op-codec.ts";
import type { Op } from "./ops.ts";

/*
 * The preview session's changes (SERVER ONLY; owner answer 1: demo changes
 * persist for that user's session). Kept in the browser as httpOnly cookies:
 * the op list, compressed (deflate), signed (HMAC-SHA256 under a key derived
 * from the preview secret, so an edited cookie is ignored whole) and split
 * into chunks, so it survives across server instances and needs no database.
 *
 * Sign-out (src/app/actions/auth.ts) clears the person's own changes. A
 * message sent to another person (a parent's message or reply, a parent's
 * weekly answer, the team's reply) stays until the browser session ends, so
 * the other account sees it when it signs in on the same browser (portal
 * Batch 3: parents' messages appear in the admin's view). Only the mock uses
 * this; the live adapter writes to the database instead.
 */

export const OPS_COOKIE = "iqu_preview_ops";
const MAX_CHUNKS = 6;
const secret = () => previewPassword() ?? "";
const options = () => ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" });

async function readJar() {
  const jar = await cookies();
  const current: (string | undefined)[] = [];
  for (let i = 0; i < MAX_CHUNKS; i++) current.push(jar.get(`${OPS_COOKIE}.${i}`)?.value);
  return { jar, current };
}

async function write(ops: Op[]): Promise<true | string> {
  const { jar } = await readJar();
  const chunks = ops.length ? encodeOps(ops, secret()) : [];
  if (chunks.length > MAX_CHUNKS) return "This preview session holds as many changes as it can. Sign out to start a fresh one.";
  chunks.forEach((value, i) => jar.set(`${OPS_COOKIE}.${i}`, value, options()));
  for (let i = chunks.length; i < MAX_CHUNKS; i++) if (jar.get(`${OPS_COOKIE}.${i}`)) jar.delete(`${OPS_COOKIE}.${i}`);
  return true;
}

export const cookieOpStore: OpStore = {
  async read() {
    const { current } = await readJar();
    return decodeOps(current, secret());
  },
  async append(op) {
    const { current } = await readJar();
    return write([...decodeOps(current, secret()), op]);
  },
};

/**
 * The same ops read from a request's cookies, for the proxy (no next/headers
 * there). Read only: the proxy never changes them.
 */
export function requestOpStore(get: (name: string) => string | undefined): OpStore {
  return {
    async read() {
      return decodeOps(Array.from({ length: MAX_CHUNKS }, (_, i) => get(`${OPS_COOKIE}.${i}`)), secret());
    },
    async append() {
      return "Read only.";
    },
  };
}

/** Sign-out: the person's own changes go with the session; messages to others stay for the browser session. */
export async function clearOps(): Promise<void> {
  const { current } = await readJar();
  await write(deliveredOnly(decodeOps(current, secret())));
}

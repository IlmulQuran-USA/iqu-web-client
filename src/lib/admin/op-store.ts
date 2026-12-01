import { deflateRawSync, inflateRawSync } from "node:zlib";
import { cookies } from "next/headers";
import type { OpStore } from "../../data/contracts/index.ts";
import type { Op } from "./ops.ts";

/*
 * The preview session's changes (SERVER ONLY; owner answer 1: demo changes
 * persist for that user's session). Kept in the browser as httpOnly cookies:
 * the op list, compressed (deflate) and split into chunks, so it survives
 * across server instances and needs no database. Cleared on sign-out
 * (src/app/actions/auth.ts). Only the mock uses it; the live adapter writes
 * to the database instead.
 */

export const OPS_COOKIE = "iqu_preview_ops";
const CHUNK = 3800;
const MAX_CHUNKS = 6;

export function encodeOps(ops: Op[]): string[] {
  const packed = deflateRawSync(Buffer.from(JSON.stringify(ops))).toString("base64url");
  const chunks: string[] = [];
  for (let i = 0; i < packed.length; i += CHUNK) chunks.push(packed.slice(i, i + CHUNK));
  return chunks;
}

export function decodeOps(chunks: (string | undefined)[]): Op[] {
  const packed = chunks.filter(Boolean).join("");
  if (!packed) return [];
  try {
    const ops = JSON.parse(inflateRawSync(Buffer.from(packed, "base64url")).toString("utf8"));
    return Array.isArray(ops) ? ops : [];
  } catch {
    return [];
  }
}

export const cookieOpStore: OpStore = {
  async read() {
    const jar = await cookies();
    const chunks: (string | undefined)[] = [];
    for (let i = 0; i < MAX_CHUNKS; i++) chunks.push(jar.get(`${OPS_COOKIE}.${i}`)?.value);
    return decodeOps(chunks);
  },
  async append(op) {
    const jar = await cookies();
    const current: (string | undefined)[] = [];
    for (let i = 0; i < MAX_CHUNKS; i++) current.push(jar.get(`${OPS_COOKIE}.${i}`)?.value);
    const chunks = encodeOps([...decodeOps(current), op]);
    if (chunks.length > MAX_CHUNKS) return "This preview session holds as many changes as it can. Sign out to start a fresh one.";
    const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
    chunks.forEach((value, i) => jar.set(`${OPS_COOKIE}.${i}`, value, options));
    for (let i = chunks.length; i < MAX_CHUNKS; i++) if (jar.get(`${OPS_COOKIE}.${i}`)) jar.delete(`${OPS_COOKIE}.${i}`);
    return true;
  },
};

/** Sign-out: the session's changes go with it. */
export async function clearOps(): Promise<void> {
  const jar = await cookies();
  for (let i = 0; i < MAX_CHUNKS; i++) if (jar.get(`${OPS_COOKIE}.${i}`)) jar.delete(`${OPS_COOKIE}.${i}`);
}

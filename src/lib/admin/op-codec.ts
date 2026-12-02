import { createHmac, timingSafeEqual } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { DELIVERED_OPS } from "../family/ops.ts";
import type { Op } from "./ops.ts";

/* The preview op cookie's format (src/lib/admin/op-store.ts): deflate, base64url, HMAC-SHA256. Pure, so tests cover it. */

const CHUNK = 3800;
const LABEL = "iqu-preview-ops:v1";

function signature(packed: string, secret: string): string {
  const key = createHmac("sha256", secret).update(LABEL).digest();
  return createHmac("sha256", key).update(packed).digest("base64url");
}

export function encodeOps(ops: Op[], secret: string): string[] {
  const packed = deflateRawSync(Buffer.from(JSON.stringify(ops))).toString("base64url");
  const signed = `${packed}~${signature(packed, secret)}`;
  const chunks: string[] = [];
  for (let i = 0; i < signed.length; i += CHUNK) chunks.push(signed.slice(i, i + CHUNK));
  return chunks;
}

/** The ops, or none when the cookie is missing, damaged or not signed by this server. */
export function decodeOps(chunks: (string | undefined)[], secret: string): Op[] {
  const signed = chunks.filter(Boolean).join("");
  if (!signed || !secret) return [];
  const cut = signed.lastIndexOf("~");
  if (cut < 1) return [];
  const packed = signed.slice(0, cut);
  const given = Buffer.from(signed.slice(cut + 1));
  const expected = Buffer.from(signature(packed, secret));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return [];
  try {
    const ops = JSON.parse(inflateRawSync(Buffer.from(packed, "base64url")).toString("utf8"));
    return Array.isArray(ops) ? ops : [];
  } catch {
    return [];
  }
}

/** Kept past sign-out: what was sent to another person. */
export function deliveredOnly(ops: Op[]): Op[] {
  return ops.filter((op) => op.k === "message.reply" || DELIVERED_OPS.has(op.k as never));
}


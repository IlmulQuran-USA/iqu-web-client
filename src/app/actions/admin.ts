"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getData } from "@/data";
import { couponCode, rand6 } from "@/lib/admin/coupons";
import { opFromForm, withoutPreviewNote } from "@/lib/admin/forms";
import { checkImport, importOp, type ImportPreview } from "@/lib/admin/import";
import type { OpBody } from "@/lib/admin/ops";
import { requireArea } from "@/lib/auth/viewer";

/*
 * The one admin write path (portal Batch 2). Every admin form posts here:
 * the signed-in admin is checked again, the form becomes an op, the same
 * rules as the live adapter validate it (src/lib/admin/ops.ts), and the op is
 * kept: on dev, for this signed-in session only (owner answer 1); nothing is
 * sent or charged. Every op is written to the audit trail.
 */

export type AdminActionState = { status: "idle" | "ok" | "error"; message?: string; at?: number };

async function run(op: OpBody, done: string): Promise<AdminActionState> {
  const viewer = await requireArea("a");
  const result = await getData().admin.apply(op, { name: viewer.name, roles: viewer.roles });
  if (!result.ok) return { status: "error", message: result.error, at: Date.now() };
  revalidatePath("/a", "layout");
  return { status: "ok", message: done, at: Date.now() };
}

export async function adminAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  await requireArea("a");
  const op = opFromForm(form);
  if (!op) return { status: "error", message: "This action is not available.", at: Date.now() };
  if (op.k === "coupon.create" && !op.code) {
    // The live plugin makes the code at save: {SHORT}-{YYMMDD}-{RAND6}-{VALUE}, six random characters.
    const snap = await getData().admin.snapshot();
    op.code = couponCode(op.courseKey, snap.anchor, op.type, op.value, rand6(randomBytes(6)));
  }
  const done = String(form.get("done") ?? "Saved.");
  const state = await run(op, getData().mode === "mock" ? done : withoutPreviewNote(done));
  return op.k === "coupon.create" && state.status === "ok" ? { ...state, message: `Coupon created: ${op.code}.${getData().mode === "mock" ? " Nothing was sent to anyone." : ""}` } : state;
}

/* ── CSV import (P12): check → preview → import ─────────────────────── */

export type ImportState =
  | { status: "idle" }
  | { status: "error"; message: string; at: number }
  | { status: "preview"; preview: ImportPreview; at: number }
  | { status: "done"; preview: ImportPreview; added: number; warned: number; noCourse: number; skipped: number; at: number };

async function fileOf(form: FormData): Promise<{ bytes: Uint8Array; name: string } | null> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return null;
  return { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name };
}

export async function importAction(_prev: ImportState, form: FormData): Promise<ImportState> {
  const viewer = await requireArea("a");
  const data = getData();
  const file = await fileOf(form);
  if (!file) return { status: "error", message: "Choose a CSV file to upload.", at: Date.now() };
  const snap = await data.admin.snapshot();
  const now = new Date();

  if (form.get("step") !== "import") {
    const checked = await checkImport(file.bytes, file.name, snap, { now, user: viewer.email, dry: form.get("dry") === "on" });
    if ("error" in checked) return { status: "error", message: checked.error, at: Date.now() };
    return { status: "preview", preview: checked.preview, at: Date.now() };
  }

  const made = await importOp(file.bytes, file.name, snap, { now, user: viewer.email, sha: String(form.get("sha") ?? ""), created: Number(form.get("created")) });
  if ("error" in made) return { status: "error", message: made.error, at: Date.now() };
  const result = await data.admin.apply(made.op, { name: viewer.name, roles: viewer.roles });
  if (!result.ok) return { status: "error", message: result.error, at: Date.now() };
  revalidatePath("/a", "layout");
  const rows = made.op.k === "import" ? made.op.rows : [];
  return {
    status: "done",
    preview: made.preview,
    added: rows.length,
    warned: made.preview.counts.warning,
    noCourse: rows.filter((r) => r.courseId === null).length,
    skipped: made.preview.counts.error,
    at: Date.now(),
  };
}

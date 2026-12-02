import { applyOp, validateOp, type Actor, type Op, type OpBody } from "../../lib/admin/ops.ts";
import type { AdminSnapshot } from "../contracts/admin.ts";
import type { AdminRepo, OpStore } from "../contracts/index.ts";
import { buildAdmin } from "./admin.ts";
import type { Dataset } from "./build.ts";

/*
 * The admin repository over the mock data (SERVER ONLY). The session's own
 * changes are a list of ops kept by an OpStore (the signed-in session's
 * cookies on dev: src/lib/admin/op-store.ts; memory in tests). A snapshot is
 * the day's base data set with those ops applied in order. Nothing is sent
 * or charged.
 */

// The base snapshot of one data set, shared by every source built over it (the proxy builds a source per request).
const baseOf = new WeakMap<Dataset, AdminSnapshot>();

const randomId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, "").slice(0, 12);

export function createMockAdmin(dataset: () => { data: Dataset; now: Date }, store: OpStore): AdminRepo {
  let base: { minute: number; snap: AdminSnapshot } | null = null;
  const baseSnapshot = () => {
    const { data, now } = dataset();
    const minute = Math.floor(now.getTime() / 60_000);
    if (!base || base.minute !== minute) {
      let snap = baseOf.get(data);
      if (!snap) baseOf.set(data, (snap = buildAdmin(data, now)));
      base = { minute, snap };
    }
    return base.snap;
  };

  async function snapshot(): Promise<AdminSnapshot> {
    const snap = structuredClone(baseSnapshot());
    for (const op of await store.read()) {
      try {
        applyOp(snap, op);
      } catch {
        // An op that no longer fits today's data (e.g. its record is gone) is skipped, never fatal.
      }
    }
    return snap;
  }

  async function apply(body: OpBody, actor: Actor): Promise<{ ok: true; op: Op } | { ok: false; error: string }> {
    const snap = await snapshot();
    const error = validateOp(body, snap, actor);
    if (error) return { ok: false, error };
    const op = { ...body, id: randomId(), at: dataset().now.toISOString(), actor: actor.name, roles: actor.roles } as Op;
    const saved = await store.append(op);
    return saved === true ? { ok: true, op } : { ok: false, error: saved };
  }

  return { snapshot, apply };
}

/** An in-memory store (tests). */
export function memoryStore(): OpStore & { ops: Op[] } {
  const ops: Op[] = [];
  return {
    ops,
    read: async () => ops,
    append: async (op) => {
      ops.push(op);
      return true;
    },
  };
}

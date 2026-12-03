import assert from "node:assert/strict";
import { test } from "node:test";
import { JUZ, juzRange } from "./juz.ts";

const ref = (s: string) => {
  const m = s.match(/ (\d+):(\d+)$/);
  assert.ok(m, `"${s}" ends with surah:ayah`);
  return { surah: Number(m[1]), ayah: Number(m[2]) };
};

test("the 30 juz run from Al-Fatiha 1:1 to An-Nas 114:6 with no gap or overlap", () => {
  assert.equal(JUZ.length, 30);
  JUZ.forEach((j, i) => assert.equal(j.juz, i + 1));
  assert.deepEqual(ref(JUZ[0].from), { surah: 1, ayah: 1 });
  assert.deepEqual(ref(JUZ[29].to), { surah: 114, ayah: 6 });
  for (let i = 1; i < JUZ.length; i++) {
    const end = ref(JUZ[i - 1].to);
    const start = ref(JUZ[i].from);
    const next = (start.surah === end.surah && start.ayah === end.ayah + 1) || (start.surah === end.surah + 1 && start.ayah === 1);
    assert.ok(next, `Juz ${i + 1} starts right after Juz ${i} ends (${JUZ[i - 1].to} → ${JUZ[i].from})`);
  }
});

test("juzRange names the range, and nothing for a juz that does not exist", () => {
  assert.equal(juzRange(23), "Ya-Sin 36:28 to Az-Zumar 39:31");
  assert.equal(juzRange(31), null);
});

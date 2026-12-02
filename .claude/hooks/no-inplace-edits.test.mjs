import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { verdict } from "./no-inplace-edits.mjs";

/* The copy-rule hook (CLAUDE.md §5): what it blocks, and what it must let through. */

const BLOCKED = [
  `sed -i 's/Quran/Qur’an/' src/content/home.ts`,
  `sed -i.bak -e 's/a/b/' docs/x.md`,
  `sed -Ei 's/a/b/g' README.md`,
  `sed --in-place 's/a/b/' src/app/page.tsx`,
  `sed 's/a/b/' -i src/app/page.tsx`,
  `find src -name '*.tsx' -exec sed -i 's/a/b/' {} +`,
  `grep -rl foo src | xargs sed -i 's/foo/bar/'`,
  `cd src && sed -i 's/a/b/' x.ts`,
  `MSYS_NO_PATHCONV=1 sed -i 's/a/b/' x.ts`,
  `perl -pi -e 's/a/b/' src/x.ts`,
  `perl -i.bak -pe 's/a/b/' src/x.ts`,
  `awk -i inplace '{print}' src/x.ts`,
  `gawk -i inplace '{gsub(/a/,"b")}1' src/x.ts`,
  `node -e "const fs=require('fs');fs.writeFileSync('src/content/home.ts', s)"`,
  `node -e "require('fs').writeFileSync(require('path').join('src','x.ts'),'')"`,
  `node --eval 'fs.appendFileSync("docs/notes.md", "x")'`,
  `node <<'EOF'\nconst fs = require("fs");\nfs.writeFileSync("src/app/s/homework/page.tsx", text);\nEOF`,
  `python -c "open('src/content/home.ts','w').write(s)"`,
  `python3 -c "from pathlib import Path; Path('content/x.md').write_text('x')"`,
  `python - <<'PY'\nopen("PRODUCT.md", "a").write("x")\nPY`,
];

const ALLOWED = [
  `npm run build`,
  `npm run test:unit`,
  `npx tsc --noEmit`,
  `npx next typegen`,
  `git status --short && git diff --cached | grep -i password`,
  `git commit -q -F - <<'EOF'\nfix: no more sed -i in src/ (use Edit)\nEOF`,
  `grep -rn "sed -i" src docs`,
  `grep -i "teacher" src/app/s/homework/page.tsx`,
  `sed -n 1,80p src/data/mock/build.ts`,
  `sed -n '/^## /p' PRODUCT.md`,
  `cat src/x.ts | sed 's/a/b/' | head`,
  `node scripts/js-budget.mjs`,
  `node qa-flows.mjs 2>&1 | grep -E "✗|dbg"`,
  `node --test .claude/hooks/no-inplace-edits.test.mjs`,
  `node -e "console.log(require('fs').readFileSync('src/x.ts','utf8').length)"`,
  `node -e "require('fs').writeFileSync('C:/tmp/out.json', '{}')"`,
  `python -c "print(open('src/x.ts').read()[:100])"`,
  `perl -ne 'print if /Quran/' src/content/home.ts`,
  `awk '{print $1}' src/x.ts`,
  `ls src/app/t`,
];

for (const command of BLOCKED) {
  test(`blocks: ${command.split("\n")[0]}`, () => assert.ok(verdict("Bash", command), command));
}
for (const command of ALLOWED) {
  test(`allows: ${command.split("\n")[0]}`, () => assert.equal(verdict("Bash", command), null, command));
}

test("PowerShell: writes into src are blocked, reads are not", () => {
  assert.ok(verdict("PowerShell", `(Get-Content src/content/home.ts) -replace 'a','b' | Set-Content src/content/home.ts`));
  assert.ok(verdict("PowerShell", `'x' | Out-File -FilePath docs/notes.md`));
  assert.equal(verdict("PowerShell", `Get-Content src/content/home.ts -TotalCount 5`), null);
  assert.equal(verdict("PowerShell", `git status 2>$null`), null);
});

test("other tools and empty input pass", () => {
  assert.equal(verdict("Edit", undefined), null);
  assert.equal(verdict("Bash", ""), null);
});

test("as a hook process: a deny decision on stdout for a blocked command, nothing for an allowed one", () => {
  const hook = fileURLToPath(new URL("./no-inplace-edits.mjs", import.meta.url));
  const run = (command) =>
    spawnSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }), encoding: "utf8" });
  const blocked = run(`sed -i 's/a/b/' src/x.ts`);
  assert.equal(blocked.status, 0);
  const out = JSON.parse(blocked.stdout);
  assert.equal(out.hookSpecificOutput.permissionDecision, "deny");
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /Edit tool/);
  const allowed = run("npm run build");
  assert.equal(allowed.status, 0);
  assert.equal(allowed.stdout, "");
  const garbage = spawnSync(process.execPath, [hook], { input: "not json", encoding: "utf8" });
  assert.equal(garbage.status, 0);
  assert.equal(garbage.stdout, "");
});

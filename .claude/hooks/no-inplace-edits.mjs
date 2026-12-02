#!/usr/bin/env node
/*
 * PreToolUse hook (CLAUDE.md §5: "Copy and text changes use the Edit tool,
 * never sed/awk/shell replacement"). Blocks shell commands that edit files in
 * place:
 *   - sed -i / --in-place, perl -i (-pi, -i.bak …), awk/gawk -i inplace;
 *   - node / python / bun / deno one-liners (-e, -c, -p, --eval, or a script
 *     piped in through a heredoc) that write into src/, docs/, content/ or
 *     the root .md files;
 *   - PowerShell Set-Content / Add-Content / Out-File / WriteAllText into those
 *     same paths.
 * Everything else passes: builds, tests, git, grep, reading with sed -n,
 * running a script file (node scripts/x.mjs). Tested by
 * .claude/hooks/no-inplace-edits.test.mjs (npm run test:hooks).
 *
 * Reads the hook input (JSON) on stdin; prints a "deny" decision with the
 * reason when it blocks, nothing when it allows. Never throws: a hook that
 * fails open is better than one that blocks every command.
 */

const PROTECTED = /(?:^|[\s"'`=(,:/\\])(?:src|docs|content)[/\\]|["'`](?:src|docs|content)["'`]|\b(?:PRODUCT|DESIGN|CLAUDE|README)\.md\b/;
const WRITES =
  /\b(?:writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|copyFileSync|renameSync|rmSync|unlinkSync|write_text|write_bytes|truncate)\b|\bopen\s*\([^)]*,\s*["'](?:w|a|r\+|w\+|a\+)b?["']|\.write\s*\(/;

/** The command with heredoc bodies and quoted strings removed: what the shell itself runs. */
function shellOnly(command) {
  const lines = command.split("\n");
  const out = [];
  let end = null;
  for (const line of lines) {
    if (end !== null) {
      if (line.trim() === end) end = null;
      continue;
    }
    out.push(line);
    const m = /<<-?\s*["']?(\w+)["']?/.exec(line);
    if (m) end = m[1];
  }
  return out.join("\n").replace(/'[^']*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""');
}

/** Each simple command (split on ; && || | newlines and $( ), with leading env assignments and wrappers dropped. */
function segments(text) {
  return text
    .split(/\n|;|&&|\|\||\||\$\(|`/)
    .map((s) => s.trim().replace(/^(?:\(|\{)\s*/, ""))
    .map((s) => s.replace(/^(?:[A-Za-z_][\w]*=\S*\s+)+/, ""))
    .map((s) => s.replace(/^(?:sudo|command|exec|time|nice|xargs(?:\s+-\S+)*|env(?:\s+[A-Za-z_]\w*=\S*)*)\s+/, ""))
    .filter(Boolean);
}

const prog = (seg) => (/^(\S+)/.exec(seg)?.[1] ?? "").replace(/^.*[/\\]/, "").replace(/\.exe$/i, "").toLowerCase();

export function verdict(tool, command) {
  if (typeof command !== "string" || !command.trim()) return null;

  if (tool === "PowerShell") {
    const writes = /\b(?:Set-Content|Add-Content|Out-File|WriteAllText|WriteAllLines|AppendAllText)\b|(?:^|[^>2])>>?\s*["']?[^\s|;]/i;
    return writes.test(command) && PROTECTED.test(command)
      ? "PowerShell is writing into a source, docs or content file."
      : null;
  }

  const shell = shellOnly(command);
  for (const seg of segments(shell)) {
    const p = prog(seg);
    const args = seg.slice(seg.indexOf(" ") + 1 || seg.length);
    // find … -exec sed -i …: look inside -exec too.
    const inner = /-exec(?:dir)?\s+(.*)$/.exec(seg)?.[1];
    for (const [name, rest] of [[p, args], ...(inner ? [[prog(inner), inner.slice(inner.indexOf(" ") + 1)]] : [])]) {
      if (name === "sed" && /(?:^|\s)(?:-[a-zA-Z]*i\S*|--in-place\S*)/.test(rest)) return "sed -i edits a file in place.";
      if (name === "perl" && /(?:^|\s)-[pnlaew0-9]*i/.test(rest)) return "perl -i edits a file in place.";
      if ((name === "awk" || name === "gawk") && /(?:^|\s)(?:-i|--include)[\s=]*["']?inplace/.test(rest)) return "awk -i inplace edits a file in place.";
    }
  }

  // Inline scripts: the code is quoted or comes through a heredoc, so look at the whole command.
  const runtimes = /(?:^|[\s;&|(`])(?:node|nodejs|bun|deno|python3?|py)(?:\.exe)?\s+(?:[^\n;&|]*\s)?(?:-e|-p|-c|--eval|--print|eval|-)(?:\s|$)|(?:^|[\s;&|(`])(?:node|bun|deno|python3?|py)(?:\.exe)?\s*(?:-\s*)?<</;
  if (runtimes.test(command) && WRITES.test(command) && PROTECTED.test(command)) {
    return "An inline node/python script is writing into a source, docs or content file.";
  }
  return null;
}

const MESSAGE =
  "Blocked by the project's copy rule (CLAUDE.md §5): use the Edit tool for changes to files, never sed -i, perl -i, awk -i inplace, " +
  "or a node/python one-liner that writes into src/, docs/ or content files (shell replacement has broken escapes and copy before). " +
  "Read the file, then make the change with Edit (or Write for a new file).";

async function main() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return;
  }
  const why = verdict(input?.tool_name, input?.tool_input?.command);
  if (!why) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: `${why} ${MESSAGE}` },
    }),
  );
}

// Run only as the hook itself; the test imports verdict() without reading stdin.
if (process.argv[1]?.replace(/\\/g, "/").endsWith("/no-inplace-edits.mjs")) {
  main().catch(() => {});
}

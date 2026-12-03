import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as nodeModule from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* /llms.txt (src/content/llms.ts) and the five older instructor slugs (parity audit, 3 Dec 2026). */
const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
type Resolve = (specifier: string, context: { parentURL?: string }) => unknown;
type ResolveHook = (specifier: string, context: { parentURL?: string }, nextResolve: Resolve) => unknown;
const { registerHooks } = nodeModule as unknown as { registerHooks: (hooks: { resolve: ResolveHook }) => void };
registerHooks({
  resolve(specifier, context, nextResolve) {
    let target: string | null = null;
    if (specifier.startsWith("@/")) target = path.join(SRC, specifier.slice(2));
    else if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith("file:")) target = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    if (target && !path.extname(target)) {
      for (const ext of [".ts", ".tsx"]) if (existsSync(target + ext)) return nextResolve(pathToFileURL(target + ext).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { llmsText } = await import("./llms.ts");
const { sitemapEntries } = await import("./sitemap.ts");
const { legacyRedirectMap, oldInstructorPaths } = await import("./legacy-paths.ts");

const origin = "https://ilmulquranus.org";

test("llms.txt: every link is a page in the sitemap or the home page; no pending or placeholder text", () => {
  const txt = llmsText(origin);
  const inSitemap = new Set(sitemapEntries(origin).map((e) => e.url));
  const links = [...txt.matchAll(/\]\((https:[^)]+)\)/g)].map((m) => m[1]);
  assert.ok(links.length > 20);
  for (const link of links) assert.ok(inSitemap.has(link) || link === `${origin}/`, `not an indexable page: ${link}`);
  assert.doesNotMatch(txt, /\[pending\]|\$XX|lorem|Students\b: \||: \|/i);
  assert.match(txt, /^# Ilm-Ul-Quran USA\n\n> /);
  assert.match(txt, /Sat & Sun, 10–11 AM CT/);
});

test("old instructor slugs go to the teacher in one hop, not to the directory", () => {
  const { paths } = legacyRedirectMap();
  for (const [from, to] of Object.entries(oldInstructorPaths)) assert.equal(paths.get(from), `/instructors/${to}`);
});

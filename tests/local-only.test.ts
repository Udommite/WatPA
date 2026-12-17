import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

// The system must run with no internet: no source file may point at an outside host.
// (XML/SVG namespace identifiers are not network calls.)
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const allowed =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|www\.w3\.org|schemas\.openxmlformats\.org)/;
test("source has no references to outside hosts", () => {
  const files = [...walk("src"), ...walk("shared"), ...walk("server"), "index.html", "vite.config.ts"].filter(
    (f) => /\.(ts|tsx|css|html|sql)$/.test(f),
  );
  const bad: string[] = [];
  for (const f of files)
    for (const m of readFileSync(f, "utf8").matchAll(/https?:\/\/[^\s"'`)<>]+/g))
      if (!allowed.test(m[0])) bad.push(f + ": " + m[0]);
  assert.deepEqual(bad, []);
});
test("the app does not depend on font, icon or script CDNs", () => {
  const html = readFileSync("index.html", "utf8");
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
});

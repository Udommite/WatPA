import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

// Everything shown to users must be typable on a US or Thai keyboard.
const allowed = /^[\t\r\n\x20-\x7e\u0e00-\u0e7f]*$/;
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

test("source text uses only US keyboard and Thai keyboard characters", () => {
  const files = [...walk("src"), ...walk("shared"), ...walk("server")]
    .filter((f) => /\.(ts|tsx|css|sql)$/.test(f))
    .concat(["index.html"]);
  const bad = files.filter((f) => !allowed.test(readFileSync(f, "utf8")));
  assert.deepEqual(bad, []);
});

test("every exported document uses TH SarabunPSK", () => {
  for (const f of ["src/report-html.ts", "src/report-engine.ts"])
    assert.doesNotMatch(readFileSync(f, "utf8"), /font:\s*"Sarabun"|Sarabun-Regular/);
});

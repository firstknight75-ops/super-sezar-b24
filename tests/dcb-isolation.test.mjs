// C8 Phase 1: يغطي src/lib و src/app/api فقط.
// components/cycle خارج النطاق — انظر Path D item 15.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const ROOTS = ["src/lib", "src/app/api"];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

// Matches runtime imports from dcb (type-only imports are allowed).
const IMPORT_RE = /import\s+(?!type\b)[^;]*from\s+["'][^"']*dcb[^"']*["']/;
// Marked exceptions are allowed.
const ALLOWED_MARKER = /dcb-isolation-allowed/;

test("operational code does not import dcb at runtime (C8 Phase 1)", () => {
  const violations = [];
  for (const root of ROOTS) {
    for (const file of walk(root)) {
      const src = readFileSync(file, "utf8");
      if (ALLOWED_MARKER.test(src)) continue;
      for (const line of src.split("\n")) {
        if (IMPORT_RE.test(line)) {
          // import-runs module is a known temporary crossing (C8.5 item 17)
          if (line.includes("import-runs")) continue;
          violations.push(`${file}: ${line.trim()}`);
        }
      }
    }
  }
  assert.deepEqual(violations, [], `Unexpected dcb runtime imports:\n${violations.join("\n")}`);
});

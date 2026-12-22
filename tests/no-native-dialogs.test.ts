import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const ROOT = join(process.cwd());
const SKIP = new Set(["node_modules", ".next", ".git"]);
const NATIVE_DIALOG = /\bwindow\.(confirm|alert|prompt)\s*\(/;

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, files);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry)) files.push(path);
  }
  return files;
}

describe("native browser dialogs", () => {
  it("does not use window.confirm, window.alert, or window.prompt", () => {
    const hits: string[] = [];
    for (const file of walk(ROOT)) {
      const source = readFileSync(file, "utf8");
      if (NATIVE_DIALOG.test(source)) hits.push(file.replace(`${ROOT}/`, ""));
    }
    assert.deepEqual(hits, []);
  });
});

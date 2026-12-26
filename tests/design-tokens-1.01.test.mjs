import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("Design 1.01: one token source, public mirror, and no new unmanaged CSS literals", () => {
  assert.match(execFileSync(process.execPath, ["scripts/design/token-governance.mjs"], { encoding: "utf8" }), /governance passed/);
});
test("Design 1.01: Open Props primitives resolve through CA Progress semantic roles", () => {
  const t = read("app/styles/tokens.css");
  assert.match(t, /--op-size-px-1:\s*4px;/);
  assert.match(t, /--size-4:\s*var\(--op-size-px-1\)/);
  assert.match(t, /--space-1:\s*var\(--size-4\)/);
  assert.match(t, /--border-width-thin:\s*var\(--op-border-size-1\)/);
  assert.match(t, /--color-brand:\s*var\(--palette-accent-indigo\)/);
  assert.match(t, /--viewer-toolbar-surface:\s*#1f2937/);
  assert.match(t, /Copyright \(c\) 2021 Adam Argyle/);
  assert.match(t, /--desktop-interface-scale:\s*1;/);
  assert.match(t, /--topbar-height:\s*92px;/);
});
test("Design 1.01: all app routes inherit the central source and isolated spreadsheet loads its generated mirror", () => {
  assert.match(read("app/layout.tsx"), /import "\.\/globals\.css"/);
  assert.match(read("app/globals.css"), /^@import "\.\/styles\/tokens\.css";/);
  assert.match(read("public/viewers/spreadsheet/index.html"), /href="\.\.\/\.\.\/design\/tokens\.css"/);
  assert.match(read("components/preferences/appearance-controls.tsx"), /var\(--palette-accent-indigo\)/);
  assert.match(read("AGENTS.md"), /Design System 1\.01/);
});

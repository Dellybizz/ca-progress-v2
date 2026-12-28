import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { activeNavigationItem } from "../components/shell/navigation-contract.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the Progress design candidate shares production data and stays separate from the default route", () => {
  const candidate = read("app/(student)/progress-preview/page.tsx");
  const current = read("app/(student)/progress/page.tsx");
  const component = read("components/progress/progress-page.tsx");
  assert.match(candidate, /await getProgressPageModel\(\)/);
  assert.match(candidate, /<ProgressPage model=\{model\} redesign preview next="\/progress-preview"\/>/);
  assert.match(candidate, /robots: \{ index: false, follow: false \}/);
  assert.doesNotMatch(candidate, /<OfflineSnapshot/);
  assert.match(current, /<OfflineSnapshot kind="progress"/);
  assert.match(current, /<ProgressPage model=\{model\} redesign\/>/);
  assert.match(component, /preview = false/);
  assert.equal(component.match(/data-progress-preview=\{preview \|\| undefined\}/g)?.length, 3);
  assert.match(read("app/(student)/progress-preview/loading.tsx"), /from "\.\.\/progress\/loading"/);
});

test("the preview uses the Progress navigation state without replacing its destination", () => {
  assert.equal(activeNavigationItem("student", "/progress-preview")?.href, "/progress");
  assert.equal(activeNavigationItem("student", "/progress")?.href, "/progress");
  assert.equal(activeNavigationItem("student", "/resources")?.href, "/resources");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("public showcase stays isolated from canonical landing and data APIs", () => {
  const route = read("app/home-preview/page.tsx");
  const showcase = read("components/public/public-showcase.tsx");
  assert.match(route, /robots: \{ index: false, follow: false \}/);
  assert.match(read("config/public-site.ts"), /PUBLIC_INDEXABLE_PATHS = \["\/"\]/);
  assert.match(route, /getAcademicCatalog/);
  assert.match(route, /getIcaiPublicCatalog/);
  assert.doesNotMatch(showcase, /CourseExplorer|sampleResources/);
  assert.doesNotMatch(showcase, /fetch\(|localStorage|sessionStorage|\/api\/|useServerAction/);
  for (const label of ["PlannerDemo", "ProgressDemo", "PracticeDemo", "TestDemo", "ResourceDemo", "NotesDemo", "FilesDemo", "AnalyticsDemo", "FocusDemo", "Ecosystem"]) assert.ok(showcase.includes(label), label);
  for (const shared of ["BrandLogo", "Button", "Icon", "Input", "Tabs", "Progress"]) assert.match(showcase, new RegExp("import .*" + shared));
});
test("showcase follows the central token registry", () => {
  const css = read("components/public/public-showcase.module.css");
  const tokens = read("app/styles/tokens.css");
  for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) assert.ok(tokens.includes(token + ":"), token);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|\d+px\b/);
});

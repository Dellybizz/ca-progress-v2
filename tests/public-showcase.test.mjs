import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("each tour section mounts near its viewport and opens its production route", () => {
  const show = read("components/public/public-showcase.tsx");
  const route = read("app/home-preview/page.tsx");
  assert.match(route, /robots: \{ index: false, follow: false \}/);
  assert.match(read("config/public-site.ts"), /PUBLIC_INDEXABLE_PATHS = \["\/"\]/);
  assert.match(show, /new IntersectionObserver/);
  assert.match(show, /ready \? children\(\) : <SectionPlaceholder/);
  assert.match(show, /requestAnimationFrame/);
  assert.match(show, /prefers-reduced-motion/);
  assert.match(show, /href=\{stage.href\} prefetch=\{false\}/);
  assert.doesNotMatch(show, /<ProgressTracker|<AnalyticsWorkspace|<PracticeOverview|<TestCentre/);
  for (const [id, href] of [
    ["planner", "/planner"], ["progress", "/progress"], ["practice", "/practice"], ["tests", "/practice/tests"],
    ["resources", "/resources"], ["notes", "/notes"], ["files", "/my-study-files"], ["focus", "/study"], ["analytics", "/analytics"],
  ]) {
    assert.ok(show.split("\n").some(line => line.includes('id: "' + id + '"') && line.includes('href: "' + href + '"')), id);
  }
  assert.match(show, /\/login\?next=%2Fprogress/);
  assert.match(show, /userId:null/);
  assert.doesNotMatch(route, /academicCatalogue|getAcademicCatalog/);
  const css = read("components/public/public-showcase.module.css");
  const tokens = read("app/styles/tokens.css");
  for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) if (token !== "--tour-enter") assert.ok(tokens.includes(token + ":"), token);
});

test("published resource metadata loads on demand and PDF clicks confirm opening Resources", () => {
  const endpoint = read("app/api/public/tour-resources/route.ts");
  assert.match(endpoint, /await academicCatalogue\(\)/);
  assert.match(endpoint, /view: "demo-paper-"/);
  assert.doesNotMatch(endpoint, /\b(item|answer)\.(download|original|cover|view)\b/);
  const resource = read("app/(student)/resources-preview/resources-preview.tsx");
  assert.match(resource, /title="Open Resources\?"/);
  assert.match(resource, /previewDocument\(null\)\}>No/);
  assert.match(resource, /href="\/resources" prefetch=\{false\}>Yes/);
  assert.match(resource, /data-resource-preview-workspace=\{!demo \|\| undefined\}/);
});

test("Notes uses the original ink engine with a transient, scroll-safe demo canvas", () => {
  const notes = read("scripts/notes/public-tour.svelte");
  assert.match(notes, /new CanvasView/);
  assert.match(notes, /new PenTool/);
  assert.match(notes, /type: 'format'/);
  assert.match(notes, /setTimeout\(resumeSample, 6000\)/);
  assert.match(notes, /ca-tour-notes-wheel/);
  assert.doesNotMatch(notes, /localStorage|indexedDB|startLibrary|installBridge/);
  assert.match(read("components/public/public-showcase.module.css"), /iframe[^\n]+pointer-events:none/);
  assert.match(read("components/public/tour-notes.tsx"), /event.origin !== window.location.origin/);
});

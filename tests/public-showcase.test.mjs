import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GET as samplePdf } from "../app/home-preview/sample-document/route.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the public journey uses one reversible Motion camera and keeps all real destinations", () => {
  const show = read("components/public/public-showcase.tsx");
  const driver = read("components/public/journey-camera.tsx");
  const route = read("app/home-preview/page.tsx");
  assert.match(route, /robots: \{ index: false, follow: false \}/);
  assert.doesNotMatch(read("config/public-site.ts"), /"\/home-preview"/);
  assert.match(show, /new IntersectionObserver/);
  assert.match(show, /ready \? children : <SectionPlaceholder/);
  assert.doesNotMatch(show, /GuestWorkspace|Study workspace shortcuts/);
  assert.match(show, /<FittedPreview frame=\{stage.frame\}/);
  assert.match(show, /target.clientWidth \/ surface.offsetWidth/);
  assert.match(show, /data-tour-fitted-progress/);
  assert.doesNotMatch(show + driver, /useJourneyMovement|--journey-detail/);
  assert.match(show, /<ProgressTracker/);
  assert.match(show, /<PlannerClient model=\{planner\}/);
  assert.doesNotMatch(show, /<TourQuestions test|id: "tests"|className=\{styles.levelControl\}/);
  assert.match(show, /id: "focus", frame: "full"/);
  assert.match(show, /id: "analytics", frame: "full"/);
  assert.match(driver, /useMotionValueEvent\(scrollY, "change", follow\)/);
  assert.match(driver, /getLayoutMotionSettings/);
  assert.doesNotMatch(show + driver, /window\.addEventListener\("scroll"|scrollTo\(/);
  assert.match(route, /getAcademicCatalog/);
  assert.match(route, /s.version.status === "published"/);
  assert.doesNotMatch(route, /academicCatalogue/);
  for (const [id, href] of [["planner", "/planner"], ["demo", "/progress"], ["practice", "/practice"], ["resources", "/resources"], ["notes", "/notes"], ["files", "/my-study-files"], ["focus", "/study"], ["analytics", "/analytics"]]) {
    assert.ok(show.split("\n").some(line => line.includes('id: "' + id + '"') && line.includes('href: "' + href + '"')), id);
  }
  assert.match(show, /userId:null/);
  const css = read("components/public/public-showcase.module.css");
  const tokens = read("app/styles/tokens.css");
  for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) if (!token.startsWith("--tour-fit-")) assert.ok(tokens.includes(token + ":"), token);
});

test("the tour PDF uses a three-page self-contained public fixture", async () => {
  const response = samplePdf();
  const source = await response.text();
  assert.equal(response.headers.get("Content-Type"), "application/pdf");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.match(source, /\/Count 3/);
  const [, xref] = source.match(/startxref\n(\d+)/) ?? [];
  assert.equal(source.slice(Number(xref), Number(xref) + 4), "xref");
  assert.match(read("components/public/journey-document.tsx"), /<UniversalPdfViewer/);
  assert.match(read("components/public/journey-document.tsx"), /presentationPage=/);
});

test("guest actions share the account/navigation confirmation without leaking file URLs", () => {
  const endpoint = read("app/api/public/tour-resources/route.ts");
  assert.match(endpoint, /await academicCatalogue\(\)/);
  assert.match(endpoint, /view: "demo-paper-"/);
  assert.doesNotMatch(endpoint, /\b(item|answer)\.(download|original|cover|view)\b/);
  const resource = read("app/(student)/resources-preview/resources-preview.tsx");
  assert.match(resource, /onDemoAction\("account", material.title\)/);
  assert.match(resource, /onDemoAction\("open", label\)/);
  assert.match(resource, /data-resource-preview-workspace=\{!demo \|\| undefined\}/);
  const dialog = read("components/public/tour-action-dialog.tsx");
  assert.match(dialog, /<Modal/);
  assert.match(dialog, /\/welcome\?next=/);
  assert.match(dialog, /\/login\?next=/);
  assert.match(dialog, /Keep exploring/);
  assert.match(read("components/public/public-showcase.tsx"), /onClickCapture=\{confirmNavigation\}/);
});

test("Notes restores the actual editor with an isolated editable notebook", () => {
  const show = read("components/public/public-showcase.tsx");
  assert.match(show, /<NotesV2Workspace source="\/notes-2\/app\/\?publicDemo=1" demo/);
  const build = read("scripts/build-notes-v2.mjs");
  assert.match(build, /publicNotebookDemo\(\)/);
  assert.match(build, /ca-public-demo-v2-/);
  assert.match(build, /await store\(notebook, sample.items\)/);
  const sample = read("scripts/notes/public-notebook-demo.ts.template");
  assert.match(sample, /newNotebook\('paper'/);
  assert.match(sample, /type: 'stroke'/);
  assert.match(sample, /doc.addItems\(pageId/);
  assert.match(sample, /prefers-reduced-motion/);
  assert.match(sample, /spacing: 21/);
  assert.match(sample, /Annual depreciation/);
  assert.doesNotMatch(sample, /localStorage|indexedDB|fetch\(/);
});

test("test answers are only revealed on completing the three-question attempt", () => {
  const show = read("components/public/tour-questions.tsx");
  assert.equal((show.match(/prompt: "/g) ?? []).length, 3);
  assert.match(show, /test && checked/);
  assert.match(show, /Object.keys\(answers\).length !== total/);
  assert.match(show, /Submit attempt/);
});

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


test("both preview URLs select the isolated design and the default stays on the existing tracker layout", () => {
  const legacyPreview = read("app/(student)/progress/preview/page.tsx");
  const component = read("components/progress/progress-page.tsx");
  const tracker = read("components/progress/progress-tracker.tsx");
  const css = read("components/progress/progress-preview.module.css");
  assert.match(legacyPreview, /redesign preview\/>/);
  assert.doesNotMatch(legacyPreview, /<OfflineSnapshot/);
  assert.match(component, /<ProgressTracker model=\{model\} redesign=\{redesign\} preview=\{preview\}/);
  assert.match(tracker, /preview = false/);
  assert.match(tracker, /preview \? <Card className=\{styles.candidateTracker\}/);
  assert.match(tracker, /\{toolbar\}[\s\S]*styles\.candidateOverview[\s\S]*<\/Card> : toolbar\}/);
  assert.match(css, /\.filterSubjectGrid \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\); \}/);
  assert.match(css, /\.page\[data-progress-preview\] \.workspace \{[^}]*grid-template-columns: var\(--size-240\)/);
  assert.match(css, /\.page\[data-progress-preview\][\s\S]*var\(--touch-target\)/);
});


test("preview presents a single tracker title, integrated save state and nested sub-unit rows", () => {
  const tracker = read("components/progress/progress-tracker.tsx");
  const css = read("components/progress/progress-preview.module.css");
  assert.match(tracker, /<h2>Syllabus tracker<\/h2>/);
  assert.match(tracker, /styles\.resultCount\}>\{overview\.total\}/);
  assert.doesNotMatch(tracker, /Saved totals · unsaved changes|>Syllabus progress<\/strong>/);
  assert.match(tracker, /className=\{styles\.commitActions\} data-dirty=\{dirty\}/);
  assert.match(tracker, /\{dirty&&<Button[^>]*onClick=\{discardChanges\}/);
  assert.match(tracker, /\{dirty\?"Save changes":"Saved"\}/);
  assert.match(tracker, /if\(!dirty\)return;\s*const warn=\(event:BeforeUnloadEvent\)=>\{event\.preventDefault\(\)/);
  assert.match(css, /\.commitActions\[data-dirty=true\] \.commitIcon[\s\S]*?color: var\(--color-danger\)/);
  assert.match(css, /\.commitActions\[data-dirty=false\] \.commitButton[\s\S]*?color: var\(--color-success\)/);
  assert.match(css, /\.unitList::before,\s*\.page\[data-progress-preview\] \.workspace \.unitRow::before \{ display: none; \}/);
  assert.match(css, /\.unitList > \.unitRow \.rowHeading \{[\s\S]*?padding-inline-start: var\(--size-32\)/);
  assert.match(css, /\.unitList > \.unitRow::before \{[\s\S]*?border-inline-start:/);
});


test("preview disclosure aligns with chapter numbers, terminates its rail, animates, and protects drafts", () => {
  const tracker = read("components/progress/progress-tracker.tsx");
  const css = read("components/progress/progress-preview.module.css");
  assert.match(tracker, /data-open=\{open\} inert=\{!open\} aria-hidden=\{!open\}/);
  assert.match(tracker, /event\.preventDefault\(\);event\.returnValue="Unsaved progress changes"/);
  assert.match(css, /\.chapterDisclosure \{[^}]*grid-template-columns: var\(--size-28\) minmax\(0,1fr\) var\(--size-28\)/);
  assert.match(css, /\.unitReveal \{[^}]*grid-template-rows: 0fr;[^}]*transition: grid-template-rows var\(--transition-base\)/);
  assert.match(css, /\.unitReveal\[data-open=true\] \{[^}]*grid-template-rows: 1fr/);
  assert.match(css, /\.unitRow:last-child::before \{[^}]*inset-block-end: auto;[^}]*height: calc\(var\(--size-8\) \+ var\(--size-14\)\)/);
});


test("preview filters use the approved resource rail, shared toggle and motion", () => {
  const tracker = read("components/progress/progress-tracker.tsx");
  const css = read("components/progress/progress-preview.module.css");
  assert.match(css, /--progress-filter-control-height: var\(--size-36\)/);
  assert.match(css, /grid-template-columns: var\(--progress-filter-control-height\) minmax\(0,1fr\)/);
  assert.match(css, /transition: grid-template-columns var\(--transition-base\)/);
  assert.match(css, /transition: grid-template-rows var\(--transition-base\), opacity var\(--transition-fast\)/);
  assert.match(css, /--progress-filter-control-height: var\(--touch-target\)/);
  assert.match(tracker, /<FilterRailToggle ref=\{filterToggleRef\}/);
  assert.match(css, /\.page\[data-progress-preview\] \.workspace\[data-filters-open=false\] \.sidebar \{[^}]*overflow: visible/);
  assert.match(tracker, /<FilterReveal open=\{accountingAvailable\}/);
  assert.match(tracker, /options=\{\[\["all","Both"\]/);
});


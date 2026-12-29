import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { filterChoicePresentation } from "../lib/design/filter-choice.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("shared filter choice keeps small standard and academic sets as tiles and larger lists in a menu", () => {
  for (const count of [1, 2, 3, 4]) assert.equal(filterChoicePresentation(count), "segments");
  for (const count of [5, 8, 12]) assert.equal(filterChoicePresentation(count), "menu");
  for (const count of [2, 4, 5, 7, 8]) assert.equal(filterChoicePresentation(count, "academic"), "tiles");
  for (const count of [9, 12, 20]) assert.equal(filterChoicePresentation(count, "academic"), "menu");
});

test("both filter cards adopt the central choice and reuse native radio and existing menu semantics", () => {
  const shared = read("components/ui/collection-controls.tsx");
  const progress = read("components/progress/progress-tracker.tsx");
  const resources = read("app/(student)/resources-preview/resources-preview.tsx");
  assert.match(shared, /filterChoicePresentation\(options.length, kind\)/);
  assert.match(shared, /return <MenuSelect/);
  assert.match(shared, /role="radiogroup"/);
  assert.match(shared, /type="radio" name=\{id\} value=\{key\} checked=\{key === value\}/);
  assert.match(shared, /aria-label=\{text\}/);
  assert.match(progress, /<FilterChoice kind="academic" label="Group"/);
  assert.match(progress, /<FilterChoice kind="academic" label="Subject"/);
  assert.match(progress, /<FilterChoice label="Accounts order"/);
  assert.match(progress, /<FilterChoice label="Completion"/);
  assert.match(resources, /<FilterChoice kind="academic" label="Level"/);
  assert.match(resources, /<FilterChoice presentation="menu" label="Material type"/);
  assert.doesNotMatch(resources, /function FilterSelect\(/);
  assert.match(read("DESIGN.md"), /Use the shared `FilterChoice`/);
});

test("segmented choices share theme, focus, touch and motion tokens", () => {
  const css = read("components/ui/collection-controls.module.css");
  assert.match(css, /\.segment\[data-active="true"\]/);
  assert.match(css, /input:focus-visible \+ \.segment/);
  assert.match(css, /min-height: var\(--touch-target\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /transition: background var\(--transition-fast\)/);
});



test("academic tiles are headingless, named, and not duplicated as removable resource chips", () => {
  const shared = read("components/ui/collection-controls.tsx");
  const resources = read("app/(student)/resources-preview/resources-preview.tsx");
  assert.match(shared, /role="radiogroup" aria-label=\{label\} data-slot="academic-filter"/);
  assert.doesNotMatch(shared, /<details|academicHeading/);
  assert.match(resources, /value === "foundation" \? "Fnd"/);
  assert.doesNotMatch(resources, /Remove filter |filterChips/);
  assert.match(resources, /Reset filters/);
});

test("filter rails have one complete shared button and dependent fields use the marker timing", () => {
  const shared = read("components/ui/collection-controls.tsx");
  const css = read("components/ui/collection-controls.module.css");
  assert.match(shared, /export function FilterRailToggle/);
  assert.match(shared, /variant=\{open \? "ghost" : "secondary"\}/);
  assert.match(shared, /<Icon name="sidebar" size="control"\/>/);
  assert.match(shared, /data-filter-reveal="" data-open=\{open\} inert=\{!open\} aria-hidden=\{!open\}/);
  assert.match(css, /grid-template-rows var\(--motion-move\) var\(--ease-standard\)/);
  assert.match(read("app/(student)/resources-preview/resources-preview.tsx"), /<FilterRailToggle open=\{open\}/);
  assert.match(read("components/progress/progress-tracker.tsx"), /<FilterRailToggle ref=/);
});

import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("the tour mounts the production interfaces with isolated demo adapters",()=>{
  const route=read("app/home-preview/page.tsx"),show=read("components/public/public-showcase.tsx");
  assert.match(route,/robots: \{ index: false, follow: false \}/);
  assert.match(read("config/public-site.ts"),/PUBLIC_INDEXABLE_PATHS = \["\/"\]/);
  for(const component of ["ProgressTracker","PlannerClient","PracticeOverview","TestCentre","ResourcesPreview","NotesV2Workspace","FileManager","StudyTimer","AnalyticsWorkspace"])assert.match(show,new RegExp("<"+component+"\\b"));
  assert.match(route,/getAcademicCatalog/);assert.match(route,/academicCatalogue/);assert.match(route,/demo-paper-/);
  assert.doesNotMatch(show,/fetch\(|localStorage|sessionStorage|\/api\/|useServerAction/);
  assert.match(show,/userId:null/);assert.match(show,/publicDemo=1/);
  assert.match(read("components/progress/progress-tracker.tsx"),/if\(demo\)\{setSavedChapters/);
  assert.match(read("components/planner/planner-client.tsx"),/if\(demo\)\{\s*setDemoTasks/);
  assert.match(read("components/study/study-timer.tsx"),/if \(demo \|\| !timer/);
  const notes=read("scripts/build-notes-v2.mjs");
  assert.match(notes,/ca-public-demo-/);assert.match(notes,/ca-public-notes-demo/);assert.match(notes,/if \(busy \|\| /);
});
test("scroll story uses continuous native movement and central tokens",()=>{
  const css=read("components/public/public-showcase.module.css"),tokens=read("app/styles/tokens.css"),show=read("components/public/public-showcase.tsx");
  assert.match(show,/requestAnimationFrame/);assert.match(show,/prefers-reduced-motion/);assert.match(show,/getBoundingClientRect/);
  assert.match(css,/transform:translateY\(calc\(\(1 - var\(--tour-enter/);
  assert.match(css,/prefers-reduced-motion:no-preference/);
  assert.match(show,/data-reduce-motion/);
  for(const [,token] of css.matchAll(/var\((--[\w-]+)/g))if(token!=="--tour-enter")assert.ok(tokens.includes(token+":"),token);
  assert.doesNotMatch(css,/#[0-9a-fA-F]{3,8}\b|\d+px\b/);
});
test("demo documents go to the Resources page, never to a document viewer",()=>{
  const resource=read("app/(student)/resources-preview/resources-preview.tsx");
  assert.match(resource,/if \(onPreview\) return <Link href="\/resources"/);
  assert.match(resource,/data-resource-preview-workspace=\{!demo \|\| undefined\}/);
  assert.match(resource,/!demo && sessionScope/);
  assert.doesNotMatch(resource,/Document opening is disabled in this public demo/);
});

test("each tour workspace opens its production route",()=>{
  const show=read("components/public/public-showcase.tsx");
  for(const [id, href] of [["planner","/planner"],["progress","/progress"],["practice","/practice"],["tests","/practice/tests"]]){
    assert.ok(show.split("\n").some(line=>line.includes('id:"'+id+'"')&&line.includes('href:"'+href+'"')),id);
  }
  for(const [id, href] of [["resources","/resources"],["notes","/notes"],["files","/my-study-files"],["focus","/study"],["analytics","/analytics"]]){
    assert.ok(show.split("\n").some(line=>line.includes('<Scene id="'+id+'"')&&line.includes('href="'+href+'"')),id);
  }
  assert.match(show,/<WindowBar href=\{chosen.href\} label=\{chosen.label\}/);
  assert.match(show,/<WindowBar href=\{href\} label=\{label\}/);
});

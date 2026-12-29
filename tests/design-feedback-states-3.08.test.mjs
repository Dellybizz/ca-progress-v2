import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
const read = path => readFileSync(path, "utf8");
const walk = dir => readdirSync(dir, {withFileTypes:true}).flatMap(entry => entry.isDirectory() ? walk(join(dir,entry.name)) : [join(dir,entry.name)]);
test("every Next route loader shares loading semantics without replacing route geometry", () => {
  const routes = walk("app").filter(path => basename(path) === "loading.tsx");
  assert.ok(routes.length >= 40);
  for (const route of routes) assert.match(read(route), /<Loading(?:Region|State)\b|export \{ default \} from/, route);
  assert.match(read("components/ui/skeleton.tsx"), /role="status" aria-atomic="true">\{label\}<\/span>\s*<div[^>]*aria-busy="true"/);
  assert.match(read("components/ui/skeleton.tsx"), /data-slot="skeleton"[\s\S]*aria-hidden="true"/);
});
test("3.08 uses central feedback slots and reduced motion with recovery stories", () => {
  for (const slot of ["empty", "empty-header", "empty-title", "empty-description", "empty-content"]) assert.ok(read("components/ui/empty-state.tsx").includes(`data-slot="${slot}"`));
  assert.match(read("components/states/status-panel.tsx"), /data-slot="alert"/);
  assert.match(read("app/styles/components.css"), /data-reduce-motion="true"\] \.ui-skeleton::after,\s*\[data-static-loading\] \.ui-skeleton::after \{ display: none; \}/);
  assert.match(read("stories/empty-state.stories.tsx"), /FilterEmptyRecovery/);
  assert.match(read("stories/status.stories.tsx"), /RetryRecovery/);
});

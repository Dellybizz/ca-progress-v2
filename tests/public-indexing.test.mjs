import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PUBLIC_INDEXABLE_PATHS, PUBLIC_RESOURCES_PATH, isPublicIndexablePath, isPublicResourcesQuery } from "../config/public-site.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("only the homepage and the public ICAI resource library are indexable", () => {
  assert.deepEqual(PUBLIC_INDEXABLE_PATHS, ["/", "/resources"]);
  assert.equal(isPublicIndexablePath(PUBLIC_RESOURCES_PATH), true);
  for (const path of ["/resources/library/example", "/home-preview", "/my-study-files", "/progress", "/notes"]) {
    assert.equal(isPublicIndexablePath(path), false, path);
  }
  assert.match(read("app/sitemap.ts"), /PUBLIC_INDEXABLE_PATHS\.map/);
});

test("resource share links canonicalize to the public URL while private and filtered views are excluded", () => {
  assert.equal(isPublicResourcesQuery([]), true);
  assert.equal(isPublicResourcesQuery(["utm_source", "utm_medium", "utm_campaign"]), true);
  for (const key of ["tab", "level", "chapterId", "communityMessageId", "view", "sort"]) {
    assert.equal(isPublicResourcesQuery(["utm_source", key]), false, key);
  }
  assert.match(read("proxy.ts"), /request\.cookies\.has\("ca_session"\) \|\| !isPublicResourcesQuery/);
  assert.match(read("app/(student)/resources/page.tsx"), /alternates:\{canonical:url\}/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { matchesSearch, normalizeSearchQuery } from "../lib/design/search.ts";

test("search matches words across labels and descriptions with flexible order and space", () => {
  assert.equal(normalizeSearchQuery("  My   FILES "), "my files");
  assert.equal(matchesSearch("files study", "My Files", "Manage study uploads"), true);
  assert.equal(matchesSearch("study missing", "My Files", "Manage study uploads"), false);
  assert.equal(matchesSearch("", "My Files"), true);
});

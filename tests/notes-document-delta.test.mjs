import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["lib/notes/document-delta.ts"], bundle: true, write: false, platform: "node", format: "esm",
});
const { createNoteDelta, applyNoteDelta } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

test("distant edits skip unchanged tables, links, page breaks and images", t => {
  const blocks = [
    { type: "paragraph", content: [{ type: "text", text: "Opening" }] },
    ...Array.from({ length: 240 }, (_, i) => [
      { type: "pageBreak" },
      { type: "table", attrs: { caFormat: "format-" + i, labels: "Financial statement ".repeat(35) } },
      { type: "image", attrs: { src: "/api/resources/" + i + "/access", crop: { x: 4, y: 25 } } },
      { type: "paragraph", content: [{ type: "text", text: "Reference",
        marks: [{ type: "link", attrs: { href: "https://example.org/" + i } }] }] },
    ]).flat(),
    { type: "paragraph", content: [{ type: "text", text: "Close" }] },
  ];
  const base = { revisionId: "old", content: { type: "doc", content: blocks } };
  const next = { ...base, revisionId: "new", content: { ...base.content, content: [
    { type: "heading" }, ...blocks.slice(1, -1), { type: "blockquote" },
  ] } };
  const delta = createNoteDelta(base, next);
  assert.equal(delta.replacements.length, 2);
  assert.deepEqual(applyNoteDelta(base, delta), next);
  assert.throws(() => applyNoteDelta(base, { ...delta, replacements: [delta.replacements[0], delta.replacements[0]] }));
  assert.throws(() => applyNoteDelta(next, delta));
  t.diagnostic(`Mixed document: ${JSON.stringify(next).length} B full, ${JSON.stringify(delta).length} B delta`);
});

test("insertions and legacy deltas still round-trip", () => {
  const base = { revisionId: "old", content: { type: "doc", content: [{ type: "image" }] } };
  const next = { ...base, revisionId: "new", content: { type: "doc", content: [{ type: "paragraph" }, { type: "image" }] } };
  assert.deepEqual(applyNoteDelta(base, createNoteDelta(base, next)), next);
});

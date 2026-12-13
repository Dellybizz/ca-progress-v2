import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const built = await build({ entryPoints: ["lib/notes/structured-document.ts"], bundle: true, write: false, platform: "node", format: "esm" });
const { DEFAULT_LAYOUT, renderNoteOpeningSpread } = await import(
  "data:text/javascript;base64," + Buffer.from(built.outputFiles[0].contents).toString("base64")
);
const paragraph = text => ({ type: "paragraph", content: [{ type: "text", text }] });
const pageBreak = { type: "pageBreak" };
const document = blocks => ({
  schemaVersion: 1, engine: "tiptap", engineSchemaVersion: 1, kind: "document",
  entryId: "test-note", revisionId: "test-revision", attachmentIds: [], sourceAttribution: null,
  content: { type: "doc", content: blocks }, layout: DEFAULT_LAYOUT,
});

test("opening spread renders the first two explicit pages and escapes text", () => {
  const input = document([paragraph("First <script>"), pageBreak, paragraph("Second"), pageBreak, paragraph("Third")]);
  const snapshot = JSON.stringify(input);
  const [left, right, third] = renderNoteOpeningSpread(input);
  assert.match(left, /First &lt;script&gt;/);
  assert.match(right, /Second/);
  assert.equal(third, undefined);
  assert.equal(JSON.stringify(input), snapshot);
});

test("opening spread stops before processing oversized blocks", () => {
  assert.deepEqual(renderNoteOpeningSpread(document([paragraph("x".repeat(70_000))])), []);
  const [page] = renderNoteOpeningSpread(document([paragraph("Small opening"), paragraph("x".repeat(70_000))]));
  assert.match(page, /Small opening/);
  assert.ok(Buffer.byteLength(page) < 1024);
});

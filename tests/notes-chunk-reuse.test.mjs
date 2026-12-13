import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["lib/notes/chunked-document.ts"], bundle: true, write: false, platform: "node", format: "esm",
});
const { readNoteChunkPointer, restoreNoteDocument, stageNoteDocument } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

test("a small insertion reuses trailing chunks and preserves exact UTF-8", async () => {
  const objects = new Map();
  let writes = 0;
  const bucket = {
    head: async key => objects.has(key) ? {} : null,
    put: async (key, bytes) => { writes++; objects.set(key, bytes); },
    get: async key => {
      const bytes = objects.get(key);
      return bytes ? { size: bytes.length, body: new Response(bytes).body } : null;
    },
  };
  const original = JSON.stringify(Array.from({ length: 18000 }, (_, i) => `${i}: ${"? accounting ".repeat(12)}`));
  const saved = readNoteChunkPointer(await stageNoteDocument(bucket, "owner", "note", original));
  const legacy = readNoteChunkPointer(JSON.stringify({ format: saved.format, chunks: saved.chunks }));
  assert.equal(await restoreNoteDocument(bucket, "owner", "note", legacy), original);
  writes = 0;
  const next = original.replace("0: ", "Opening: ").replace("9000: ", "9000 adjusted: ");
  const updated = readNoteChunkPointer(await stageNoteDocument(bucket, "owner", "note", next, { pointer: legacy, json: original }));
  assert.ok(writes <= 4, `wrote ${writes} chunks`);
  assert.equal(await restoreNoteDocument(bucket, "owner", "note", updated), next);
  assert.equal(updated.chunks.at(-1), legacy.chunks.at(-1));
  assert.ok(updated.chunks.filter(hash => legacy.chunks.includes(hash)).length >= legacy.chunks.length - 2);
  const corrupt = readNoteChunkPointer(JSON.stringify({ ...updated, sizes: updated.sizes.map((size, index) => index ? size : size - 1) }));
  await assert.rejects(restoreNoteDocument(bucket, "owner", "note", corrupt), /integrity/);
});

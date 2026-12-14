import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["lib/notes/lossless-codec.ts"], bundle: true, write: false, platform: "node", format: "esm",
});
const { decodeNoteGzip, gzipIfSmaller, NOTE_GZIP_TYPE, NotePayloadLimitError, readNoteRequest } =
  await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

function mixedNotebook() {
  return { document: { revisionId: "fixture", attachmentIds: ["photo-original"], layout: { paper: "a4" },
    content: Array.from({ length: 20 }, (_, page) => [
      { type: "pageBreak", attrs: { page } },
      { type: "paragraph", attrs: { dir: "auto", lineHeight: "1.5" }, content: [
        { type: "text", text: "बही ₹ اختبار 🧾", marks: [{ type: "link", attrs: { href: "https://example.org/?a=1&b=2" } }] },
      ] },
      { type: "image", attrs: { src: "/api/resources/photo-original/access", crop: { x: 15, y: 29 } } },
      { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { colspan: 2 } }] }] },
      { type: "ink", attrs: { strokes: Array.from({ length: 200 }, (_, n) =>
        ({ points: [[n + page, n * 2, 0.125], [n + 1, n * 2 + 1, 0.75]], cuts: [[n * 2, n, 5]] })) } },
    ]),
  } };
}

test("a mixed notebook survives compressed and legacy JSON requests exactly", async t => {
  const value = mixedNotebook();
  const raw = new Blob([JSON.stringify(value)]);
  const compressed = await gzipIfSmaller(raw);
  assert.ok(compressed.size < raw.size / 2);
  t.diagnostic(`Mixed notebook JSON: ${raw.size} B raw, ${compressed.size} B gzip`);
  for (const [contentType, body] of [[NOTE_GZIP_TYPE, compressed], ["application/json", raw]]) {
    const request = new Request("https://example.org/api/notes", { method: "POST", body, headers: { "content-type": contentType } });
    assert.deepEqual(await readNoteRequest(request), value);
  }
});

test("bounded inflation rejects oversized output and corrupt streams", async () => {
  const compressed = await gzipIfSmaller(new Blob(["A".repeat(100_000)]));
  await assert.rejects(decodeNoteGzip(compressed.stream(), 2000), NotePayloadLimitError);
  const bad = new Blob(["invalid"]);
  await assert.rejects(decodeNoteGzip(bad.stream(), 2000));
  assert.equal(await gzipIfSmaller(new Blob(["small edit"])), null);
});

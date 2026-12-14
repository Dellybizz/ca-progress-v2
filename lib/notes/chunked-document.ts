import { decodeNoteGzip, gzipIfSmaller } from "./lossless-codec";
import { Buffer } from "node:buffer";
import { PRIVATE_NOTE_SNAPSHOT_MAX_BYTES } from "./content-limits";
import type { ResourceR2Bucket } from "@/lib/resources/r2";

const chunkSize = 256 * 1024;
const digestPattern = /^[a-f0-9]{64}$/;

const maxChunks = Math.ceil(PRIVATE_NOTE_SNAPSHOT_MAX_BYTES / chunkSize);

type ChunkPointer = { format: "note-chunks-v1"; chunks: string[]; sizes?: number[] };
type PreviousSnapshot = { pointer: ChunkPointer; json: string };

function pointerSizes(pointer: ChunkPointer, total: number) {
  return pointer.sizes ?? pointer.chunks.map((_, index) =>
    Math.min(chunkSize, total - index * chunkSize));
}

type Range = { start: number; end: number; hash?: string };

function reusableRanges(before: Uint8Array<ArrayBuffer>, after: Uint8Array<ArrayBuffer>, pointer: ChunkPointer) {
  const ranges: Range[] = [];
  const haystack = Buffer.from(after.buffer, after.byteOffset, after.byteLength);
  let oldOffset = 0;
  let cursor = 0;
  function addGap(end: number) {
    for (; cursor < end; cursor += chunkSize) {
      ranges.push({ start: cursor, end: Math.min(cursor + chunkSize, end) });
    }
    cursor = end;
  }

  for (const [index, size] of pointerSizes(pointer, before.length).entries()) {
    const chunk = before.subarray(oldOffset, oldOffset + size);
    oldOffset += size;
    // Small internal fragments from previous edits are cheap to repack and
    // otherwise accumulate in the manifest after repeated insertions.
    if (size < chunkSize / 2 && index < pointer.chunks.length - 1) continue;
    const start = haystack.indexOf(chunk, cursor);
    if (start === -1) continue;
    addGap(start);
    cursor = start + size;
    ranges.push({ start, end: cursor, hash: pointer.chunks[index] });
  }
  addGap(after.length);
  return ranges;
}

function objectKey(owner: string, note: string, hash: string) {
  return `notes-v2/${encodeURIComponent(owner)}/${encodeURIComponent(note)}/${hash}`;
}

async function digest(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
}

export function readNoteChunkPointer(json: string) {
  if (!json.startsWith('{"format":"note-chunks-v1"')) return null;
  const pointer = JSON.parse(json) as ChunkPointer;
  if (!Array.isArray(pointer.chunks) || pointer.chunks.length < 1 || pointer.chunks.length > maxChunks ||
      !pointer.chunks.every(hash => typeof hash === "string" && digestPattern.test(hash))) {
    throw new Error("Invalid notebook storage pointer.");
  }
  if (pointer.sizes !== undefined &&
    (!Array.isArray(pointer.sizes) || pointer.sizes.length !== pointer.chunks.length ||
      pointer.sizes.some(size => !Number.isInteger(size) || size < 1 || size > chunkSize) ||
      pointer.sizes.reduce((sum, size) => sum + size, 0) > PRIVATE_NOTE_SNAPSHOT_MAX_BYTES)) {
    throw new Error("Invalid notebook chunk sizes.");
  }
  return pointer;
}

// Stage complete immutable objects before the existing D1 note transaction.
export async function stageNoteDocument(
  bucket: ResourceR2Bucket, owner: string, note: string, json: string, previous?: PreviousSnapshot, openingSpread?: string[],
) {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(json);
  if (bytes.length <= chunkSize) return json;
  if (bytes.length > PRIVATE_NOTE_SNAPSHOT_MAX_BYTES) throw new Error("Structured note exceeds the current upload budget.");

  let ranges = previous ? reusableRanges(encoder.encode(previous.json), bytes, previous.pointer) : [];
  // Keep the existing pointer budget. Exceptional fragmentation repacks the
  // note, while ordinary edits can reuse verified objects anywhere in the note.
  if (!ranges.length || ranges.length > maxChunks) {
    ranges = [];
    for (let start = 0; start < bytes.length; start += chunkSize) {
      ranges.push({ start, end: Math.min(start + chunkSize, bytes.length) });
    }
  }

  const chunks: string[] = [];
  const sizes: number[] = [];
  for (const range of ranges) {
    let hash = range.hash;
    if (!hash) {
      const part = bytes.slice(range.start, range.end);
      hash = await digest(part);
      const key = objectKey(owner, note, hash);
      if (!bucket.head || !(await bucket.head(key))) {
        const compressed = await gzipIfSmaller(new Blob([part]));
        if (compressed) await bucket.put(key, compressed, { customMetadata: { noteCodec: "gzip" } });
        else await bucket.put(key, part);
      }
    }
    chunks.push(hash);
    sizes.push(range.end - range.start);
  }
  return JSON.stringify({ format: "note-chunks-v1", chunks, sizes, ...(openingSpread?.length ? { openingSpread } : {}) } satisfies ChunkPointer);
}

export async function restoreNoteDocument(bucket: ResourceR2Bucket, owner: string, note: string, pointer: ChunkPointer) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let json = "";
  let total = 0;
  for (const [index, hash] of pointer.chunks.entries()) {
    const object = await bucket.get(objectKey(owner, note, hash));
    if (!object || object.size > chunkSize) throw new Error("Notebook content is unavailable.");
    const compressed = object.customMetadata?.noteCodec === "gzip";
    const bytes = compressed ? await decodeNoteGzip(object.body, pointer.sizes?.[index] ?? chunkSize)
      : new Uint8Array(await new Response(object.body).arrayBuffer());
    total += bytes.length;
    if ((!compressed && bytes.length !== object.size) || total > PRIVATE_NOTE_SNAPSHOT_MAX_BYTES ||
        (pointer.sizes && pointer.sizes[index] !== bytes.length)) {
      throw new Error("Notebook chunk size failed integrity verification.");
    }
    if (await digest(bytes) !== hash) throw new Error("Notebook content failed integrity verification.");
    json += decoder.decode(bytes, { stream: true });
  }
  return json + decoder.decode();
}

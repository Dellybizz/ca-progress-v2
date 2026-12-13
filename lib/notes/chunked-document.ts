import { PRIVATE_NOTE_SNAPSHOT_MAX_BYTES } from "./content-limits";
import type { ResourceR2Bucket } from "@/lib/resources/r2";

const chunkSize = 256 * 1024;
const digestPattern = /^[a-f0-9]{64}$/;

type ChunkPointer = { format: "note-chunks-v1"; chunks: string[] };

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
  if (!Array.isArray(pointer.chunks) || pointer.chunks.length < 1 || pointer.chunks.length > Math.ceil(PRIVATE_NOTE_SNAPSHOT_MAX_BYTES / chunkSize) ||
      !pointer.chunks.every(hash => typeof hash === "string" && digestPattern.test(hash))) {
    throw new Error("Invalid notebook storage pointer.");
  }
  return pointer;
}

// Stage complete immutable objects before the existing D1 note transaction.
export async function stageNoteDocument(bucket: ResourceR2Bucket, owner: string, note: string, json: string) {
  const bytes = new TextEncoder().encode(json);
  if (bytes.length <= chunkSize) return json;
  if (bytes.length > PRIVATE_NOTE_SNAPSHOT_MAX_BYTES) throw new Error("Structured note exceeds the current upload budget.");
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const part = bytes.slice(offset, offset + chunkSize);
    const hash = await digest(part);
    const key = objectKey(owner, note, hash);
    if (!bucket.head || !(await bucket.head(key))) await bucket.put(key, part);
    chunks.push(hash);
  }
  return JSON.stringify({ format: "note-chunks-v1", chunks } satisfies ChunkPointer);
}

export async function restoreNoteDocument(bucket: ResourceR2Bucket, owner: string, note: string, pointer: ChunkPointer) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let json = "";
  for (const hash of pointer.chunks) {
    const object = await bucket.get(objectKey(owner, note, hash));
    if (!object || object.size > chunkSize) throw new Error("Notebook content is unavailable.");
    const bytes = new Uint8Array(await new Response(object.body).arrayBuffer());
    if (await digest(bytes) !== hash) throw new Error("Notebook content failed integrity verification.");
    json += decoder.decode(bytes, { stream: true });
  }
  return json + decoder.decode();
}

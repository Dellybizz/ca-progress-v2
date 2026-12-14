import { PRIVATE_NOTE_SNAPSHOT_MAX_BYTES } from "./content-limits";

export const NOTE_GZIP_TYPE = "application/vnd.ca-progress.note+gzip";
export const NOTE_REQUEST_MAX_BYTES = PRIVATE_NOTE_SNAPSHOT_MAX_BYTES + 1024 * 1024;

export class NotePayloadLimitError extends Error {
  constructor() { super("Notebook payload is too large."); }
}

async function readBytes(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => undefined);
        throw new NotePayloadLimitError();
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.byteLength;
  }
  return output;
}

export async function gzipIfSmaller(source: Blob): Promise<Blob | null> {
  if (source.size < 1024 || typeof CompressionStream !== "function" ||
      typeof DecompressionStream !== "function") return null;
  try {
    const stream = source.stream().pipeThrough(new CompressionStream("gzip"));
    const compressed = await readBytes(stream, source.size - 1);
    return new Blob([compressed], { type: NOTE_GZIP_TYPE });
  } catch {
    return null;
  }
}

export function decodeNoteGzip(stream: ReadableStream<Uint8Array>, limit: number) {
  // Bound both what we receive and what the inflater is allowed to produce.
  let inputSize = 0;
  return readBytes(stream.pipeThrough(new TransformStream<Uint8Array, BufferSource>({
    transform(chunk, controller) {
      inputSize += chunk.byteLength;
      if (inputSize > limit) throw new NotePayloadLimitError();
      controller.enqueue(new Uint8Array(chunk));
    },
  })).pipeThrough(new DecompressionStream("gzip")), limit);
}

export async function readNoteRequest(request: Request) {
  if (!request.body) throw new Error("Missing note payload.");
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  const bytes = contentType === NOTE_GZIP_TYPE
    ? await decodeNoteGzip(request.body, NOTE_REQUEST_MAX_BYTES)
    : await readBytes(request.body, NOTE_REQUEST_MAX_BYTES);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

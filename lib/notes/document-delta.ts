import type { NoteNode, StructuredNote } from "./structured-document";

export type NoteDelta = {
  baseDocumentRevision: string;
  start: number;
  remove: number;
  insert: NoteNode[];
  metadata: Omit<StructuredNote, "content">;
  root: Omit<NoteNode, "content">;
};

export function createNoteDelta(base: StructuredNote, next: StructuredNote): NoteDelta {
  const previous = base.content.content ?? [];
  const { content, ...metadata } = next;
  const { content: blocks = [], ...root } = content;
  let start = 0;
  while (start < previous.length && start < blocks.length &&
    JSON.stringify(previous[start]) === JSON.stringify(blocks[start])) start++;
  let end = 0;
  while (end < previous.length - start && end < blocks.length - start &&
    JSON.stringify(previous[previous.length - end - 1]) === JSON.stringify(blocks[blocks.length - end - 1])) end++;
  return { baseDocumentRevision: base.revisionId, start, remove: previous.length - start - end,
    insert: blocks.slice(start, blocks.length - end), metadata, root };
}

export function applyNoteDelta(base: StructuredNote, delta: NoteDelta): StructuredNote {
  const blocks = base.content.content ?? [];
  if (delta?.baseDocumentRevision !== base.revisionId) throw new Error("Notebook base revision changed.");
  const { start, remove, insert, metadata, root } = delta;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(remove) ||
    start < 0 || remove < 0 || start + remove > blocks.length ||
    !Array.isArray(insert) || !metadata || root?.type !== "doc") throw new Error("Invalid notebook delta.");
  return { ...metadata, content: { ...root, content: [
    ...blocks.slice(0, start), ...insert, ...blocks.slice(start + remove),
  ] } };
}

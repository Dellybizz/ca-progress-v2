import type { NoteNode, StructuredNote } from "./structured-document";

export type NoteDelta = {
  baseDocumentRevision: string;
  start: number;
  remove: number;
  insert: NoteNode[];
  replacements?: Array<[number, NoteNode]>;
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
  const delta = { baseDocumentRevision: base.revisionId, start, remove: previous.length - start - end,
    insert: blocks.slice(start, blocks.length - end), metadata, root };
  if (previous.length !== blocks.length || delta.insert.length < 3) return delta;
  const replacements: Array<[number, NoteNode]> = [];
  for (let index = start; index < blocks.length - end; index++) {
    if (JSON.stringify(previous[index]) !== JSON.stringify(blocks[index])) replacements.push([index, blocks[index]]);
  }
  return JSON.stringify(replacements).length < JSON.stringify(delta.insert).length
    ? { ...delta, start: -1, remove: 0, insert: [], replacements }
    : delta;
}

export function applyNoteDelta(base: StructuredNote, delta: NoteDelta): StructuredNote {
  const blocks = base.content.content ?? [];
  if (delta?.baseDocumentRevision !== base.revisionId) throw new Error("Notebook base revision changed.");
  const { start, remove, insert, replacements, metadata, root } = delta;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(remove) ||
    (replacements === undefined ? start < 0 : start !== -1) || remove < 0 || start + remove > blocks.length ||
    !Array.isArray(insert) || !metadata || root?.type !== "doc") throw new Error("Invalid notebook delta.");
  if (replacements === undefined) {
    return { ...metadata, content: { ...root, content: [
      ...blocks.slice(0, start), ...insert, ...blocks.slice(start + remove),
    ] } };
  }
  if (remove !== 0 || insert.length || !Array.isArray(replacements) || replacements.length > blocks.length) {
    throw new Error("Invalid notebook replacements.");
  }
  const content = blocks.slice();
  let lastIndex = -1;
  for (const replacement of replacements) {
    if (!Array.isArray(replacement) || replacement.length !== 2) throw new Error("Invalid notebook replacement.");
    const [index, node] = replacement;
    if (!Number.isSafeInteger(index) || index <= lastIndex || index >= blocks.length || !node || typeof node !== "object") {
      throw new Error("Invalid notebook replacement.");
    }
    content[index] = node;
    lastIndex = index;
  }
  return { ...metadata, content: { ...root, content } };
}

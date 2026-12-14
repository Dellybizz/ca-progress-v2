import type {NoteNode} from './structured-document';

export function privateNotePreview(root: NoteNode) {
  let text = "";
  function visit(node: NoteNode) {
    if (text.length >= 8_000) return;
    if (node.type === "text") text += (node.text ?? "").slice(0, 8_000 - text.length) + " ";
    for (const child of node.content ?? []) {
      if (text.length >= 8_000) break;
      visit(child);
    }
  }
  visit(root);
  const excerpt = text.trim().replace(/[&<>]/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[character] ?? character);
  return "<p>Open the notebook to view the complete content.</p>" + (excerpt ? `<p>${excerpt}</p>` : "");
}

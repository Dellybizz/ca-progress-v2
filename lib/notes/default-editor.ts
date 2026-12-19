// The deployed Svelte editor keeps its original base for saved notebooks and its service worker.
export const DEFAULT_NOTES_EDITOR = "/notes-2/app/";

type Params = Record<string, string | string[] | undefined>;

export function defaultNotesHref(params: Params = {}) {
  const notebook = params.notebook;
  return typeof notebook === "string" && notebook
    ? DEFAULT_NOTES_EDITOR + "?" + new URLSearchParams({ notebook }).toString()
    : DEFAULT_NOTES_EDITOR;
}

export function notesWorkspaceHref(params: Params = {}) {
 const notebook=params.notebook;
 return typeof notebook==='string'&&notebook?'/notes?'+new URLSearchParams({notebook}):'/notes';
}

// These records still use the first editor's server-side schema. Never silently
// replace a linked draft with a new, unrelated local notebook.
export function hasLinkedNoteContext(params: Params) {
  return ["subjectId", "chapterId", "draft"].some(
    (key) => typeof params[key] === "string" && Boolean(params[key]),
  );
}

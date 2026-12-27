type ScrollLock = { isTop: () => boolean; release: () => void };
const active = new WeakMap<Document, symbol[]>();

/** A document stays locked until the last overlay or expanded surface closes. */
export function lockDocumentScroll(document: Document): ScrollLock {
  const stack = active.get(document) ?? [];
  const token = Symbol();
  stack.push(token);
  active.set(document, stack);
  document.body.setAttribute("data-scroll-locked", "");
  return {
    isTop: () => stack.at(-1) === token,
    release() {
      const index = stack.indexOf(token);
      if (index < 0) return;
      stack.splice(index, 1);
      if (!stack.length) {
        active.delete(document);
        document.body.removeAttribute("data-scroll-locked");
      }
    },
  };
}

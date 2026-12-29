"use client";

import { useEffect, type PointerEvent as ReactPointerEvent } from "react";

const compatibilityWindowMs = 500;
type DocumentInput = {
  consumers: number;
  touchAt: number;
  recordPointer: (event: PointerEvent) => void;
  recordKeyboard: () => void;
};
const inputs = new WeakMap<Document, DocumentInput>();

/** Adapt React Aria's touch compatibility window for shared hover surfaces. */
export function retainPointerInput(document: Document) {
  let state = inputs.get(document);
  if (!state) {
    const next: DocumentInput = {
      consumers: 0,
      touchAt: -Infinity,
      recordPointer(event) { if (event.pointerType === "touch") next.touchAt = performance.now(); },
      recordKeyboard() { next.touchAt = -Infinity; },
    };
    state = next;
    inputs.set(document, state);
    document.addEventListener("pointerdown", state.recordPointer, true);
    document.addEventListener("pointerup", state.recordPointer, true);
    document.addEventListener("keydown", state.recordKeyboard, true);
  }
  state.consumers++;
  const retained = state;
  return () => {
    if (--retained.consumers > 0) return;
    document.removeEventListener("pointerdown", retained.recordPointer, true);
    document.removeEventListener("pointerup", retained.recordPointer, true);
    document.removeEventListener("keydown", retained.recordKeyboard, true);
    inputs.delete(document);
  };
}

function followsTouch(document: Document) {
  const input = inputs.get(document);
  return Boolean(input && performance.now() - input.touchAt < compatibilityWindowMs);
}

export function allowsPointerHover(document: Document, pointerType: string) {
  return pointerType === "pen" || (pointerType === "mouse" && !followsTouch(document));
}

export function isHoverPointer(event: ReactPointerEvent<HTMLElement>) {
  return allowsPointerHover(event.currentTarget.ownerDocument, event.pointerType);
}

export function isKeyboardVisibleFocus(target: HTMLElement) {
  return target.matches(":focus-visible") && !followsTouch(target.ownerDocument);
}

export function usePointerInput() {
  useEffect(() => retainPointerInput(document), []);
}

"use client";

import { hover, press } from "motion";
import { useCallback, type Ref } from "react";
import { allowsPointerHover, retainPointerInput } from "./pointer-input";

function isAvailable(element: HTMLElement) {
  return !element.matches(':disabled, [aria-disabled="true"], [aria-busy="true"]');
}

/** Motion supplies gesture state. Native controls still own activation and focus. */
export function useInteractionMotion<T extends HTMLElement>(ref?: Ref<T>) {
  return useCallback((node: T | null) => {
    if (!node) return;
    const clearHover = () => node.removeAttribute("data-interaction-hover");
    const clearPress = () => node.removeAttribute("data-interaction-press");
    const releaseInput = retainPointerInput(node.ownerDocument);
    const removeHover = hover(node, (_, event) => {
      if (!allowsPointerHover(node.ownerDocument, event.pointerType)) return;
      node.setAttribute("data-interaction-hover", "");
      return clearHover;
    });
    const removePress = node.matches("button, a[href]") ? press(node, (element, event) => {
      // Nested controls retain their own feedback and native click behavior.
      const target = (event.target as Element | null)?.closest?.('button, a[href], input, select, textarea, [role="button"]');
      if (!isAvailable(node) || (target && target !== element && node.contains(target))) return;
      node.setAttribute("data-interaction-press", "");
      return clearPress;
    }) : undefined;
    node.setAttribute("data-interaction-motion", "");
    const releaseRef = typeof ref === "function" ? ref(node) : undefined;
    if (ref && typeof ref !== "function") ref.current = node;

    return () => {
      removeHover();
      removePress?.();
      releaseInput();
      clearHover();
      clearPress();
      node.removeAttribute("data-interaction-motion");
      if (typeof releaseRef === "function") releaseRef();
      else if (typeof ref === "function") ref(null);
      else if (ref) ref.current = null;
    };
  }, [ref]);
}

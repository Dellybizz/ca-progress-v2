import {
  autoUpdate, computePosition, flip, offset, shift, size,
  type Placement, type ReferenceElement,
} from "@floating-ui/dom";

const edge = 8;

/** Place a nonmodal surface while its reference and content are mounted. */
export function positionFloating(reference: ReferenceElement, floating: HTMLElement, placement: Placement) {
  const original = {
    maxWidth: floating.style.maxWidth, maxHeight: floating.style.maxHeight,
    position: floating.style.position, left: floating.style.left, top: floating.style.top,
    right: floating.style.right, opacity: floating.style.opacity,
  };
  const computed = getComputedStyle(floating);
  const { maxWidth, maxHeight } = computed;
  const cap = (authorLimit: string, available: number) => {
    const viewportLimit = `${Math.max(0, available)}px`;
    if (authorLimit === "none" || !authorLimit) return viewportLimit;
    const combined = `min(${authorLimit}, ${viewportLimit})`;
    return CSS.supports("max-width", combined) ? combined : authorLimit;
  };
  let active = true;
  let generation = 0;
  const stop = autoUpdate(reference, floating, () => {
    const request = ++generation;
    void computePosition(reference, floating, {
      strategy: "fixed",
      placement,
      middleware: [
        offset(4),
        flip({ padding: edge }),
        shift({ padding: edge }),
        size({ padding: edge, apply({ availableWidth, availableHeight }) {
          if (!active || request !== generation) return;
          floating.style.maxWidth = cap(maxWidth, availableWidth);
          floating.style.maxHeight = cap(maxHeight, availableHeight);
        } }),
      ],
    }).then(({ x, y }) => {
      if (!active || request !== generation) return;
      Object.assign(floating.style, { position: "fixed", left: `${x}px`, top: `${y}px`, right: "auto", opacity: "1" });
    });
  });
  return () => { active = false; stop(); Object.assign(floating.style, original); };
}

export function pointReference(x: number, y: number, contextElement: Element) {
  return { contextElement, getBoundingClientRect: () => new DOMRect(x, y, 0, 0) };
}

import {
  autoUpdate, computePosition, flip, offset, shift, size,
  type Placement, type ReferenceElement,
} from "@floating-ui/dom";

const edge = 8;

/** Place a nonmodal surface while its reference and content are mounted. */
export function positionFloating(reference: ReferenceElement, floating: HTMLElement, placement: Placement) {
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
          floating.style.maxWidth = `${Math.max(0, availableWidth)}px`;
          floating.style.maxHeight = `${Math.max(0, availableHeight)}px`;
        } }),
      ],
    }).then(({ x, y }) => {
      if (!active || request !== generation) return;
      Object.assign(floating.style, { position: "fixed", left: `${x}px`, top: `${y}px`, right: "auto", opacity: "1" });
    });
  });
  return () => { active = false; stop(); };
}

export function pointReference(x: number, y: number, contextElement: Element) {
  return { contextElement, getBoundingClientRect: () => new DOMRect(x, y, 0, 0) };
}

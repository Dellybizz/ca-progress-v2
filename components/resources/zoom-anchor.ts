export type ZoomAnchor = { element: HTMLElement; x: number; y: number; fractionX: number; fractionY: number };

export function captureZoomAnchor(element: HTMLElement | null, x: number, y: number): ZoomAnchor | null {
  const rect = element?.getBoundingClientRect();
  if (!element || !rect?.width || !rect.height) return null;
  return { element, x, y, fractionX: (x - rect.left) / rect.width, fractionY: (y - rect.top) / rect.height };
}

export function restoreZoomAnchor(viewport: HTMLElement, anchor: ZoomAnchor) {
  if (!viewport.contains(anchor.element)) return;
  const rect = anchor.element.getBoundingClientRect();
  viewport.scrollLeft += rect.left + rect.width * anchor.fractionX - anchor.x;
  viewport.scrollTop += rect.top + rect.height * anchor.fractionY - anchor.y;
}

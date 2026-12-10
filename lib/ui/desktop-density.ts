/** Convert viewport-space pixels to layout-space pixels under the desktop UI scale.
 * Pointer positions and bounding rectangles stay in viewport coordinates. */
export function desktopInterfaceScale(): number {
  if (typeof document === "undefined") return 1;
  const scale=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("zoom"));
  return Number.isFinite(scale)&&scale>0?scale:1;
}
export function viewportToLayout(value:number):number { return value/desktopInterfaceScale(); }

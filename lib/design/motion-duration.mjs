/** A CSS time may be serialized in either unit by the browser or optimizer. */
export function parseMotionTime(token) {
  const match = token.trim().match(/^([+-]?(?:\d*\.\d+|\d+\.?)(?:e[+-]?\d+)?)(ms|s)$/i);
  if (!match) return 0;
  const milliseconds = Number(match[1]) * (match[2].toLowerCase() === "s" ? 1000 : 1);
  return Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : 0;
}

export function motionDuration(element, role) {
  const token = element.ownerDocument.defaultView?.getComputedStyle(element).getPropertyValue(`--motion-${role}`);
  return parseMotionTime(token ?? "");
}


/** Motion accepts a bezier tuple, while the CSS registry exposes a CSS function. */
export function parseMotionEase(token) {
  const points = token.trim().match(/^cubic-bezier\(([^)]+)\)$/)?.[1].split(",").map(Number);
  return points?.length === 4 && points.every(Number.isFinite) ? points : "linear";
}

export function parseMotionTime(token: string): number;
export function motionDuration(element: HTMLElement, role: "feedback" | "base" | "emphasis"): number;
export function parseMotionEase(token: string): [number, number, number, number] | "linear";

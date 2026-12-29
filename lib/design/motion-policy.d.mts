export type MotionMode = "full" | "lightweight" | "reduced";
export function motionMode(doc: Document, browser?: Window | null): MotionMode;
export function observeMotionMode(doc: Document, listener: () => void, browser?: Window | null): () => void;
export function motionScrollBehavior(doc: Document): ScrollBehavior;

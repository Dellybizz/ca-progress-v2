"use client";

import { useSyncExternalStore } from "react";
import { motionMode, observeMotionMode, type MotionMode } from "./motion-policy.mjs";

const subscribe = (listener: () => void) => observeMotionMode(document, listener);
const read = () => motionMode(document);
const server = (): MotionMode => "reduced";

export function useMotionMode() {
  return useSyncExternalStore(subscribe, read, server);
}

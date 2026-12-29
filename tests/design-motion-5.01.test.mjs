import assert from "node:assert/strict";
import test from "node:test";
import { parseMotionTime, motionDuration } from "../lib/design/motion-duration.mjs";
import { unmanagedMotion } from "../scripts/design/motion-governance.mjs";

test("motion governance rejects raw values and token fallbacks in timing declarations", () => {
  assert.equal(unmanagedMotion([
    ["animation-duration", "240ms"],
    ["transition", "opacity var(--motion-fast, .15s) var(--ease-standard)"],
    ["transition-timing-function", "cubic-bezier(.2, 0, .5, 1)"],
    ["--drawer-easing", "ease-in-out"],
    ["animation", "spin var(--motion-spinner) steps(2)"],
    ["animation", "local-shimmer var(--motion-shimmer) var(--ease-balanced) infinite"],
  ]).length, 6);
});

test("motion governance accepts central tokens and leaves unrelated properties alone", () => {
  assert.deepEqual(unmanagedMotion([
    ["transition", "opacity var(--transition-base)"],
    ["animation", "var(--loading-spin)"],
    ["animation-delay", "var(--motion-ambient-offset)"],
    ["-webkit-transition", "none"],
    ["background-image", "linear-gradient(45deg, #000, #fff)"],
  ]), []);
});

test("CSS times keep their duration after production minification", () => {
  assert.equal(parseMotionTime("180ms"), 180);
  assert.equal(parseMotionTime(" .18s "), 180);
  assert.equal(parseMotionTime("1.4s"), 1400);
  assert.equal(parseMotionTime("1e-5s"), .01);
  assert.equal(parseMotionTime("-180ms"), 0);
  assert.equal(parseMotionTime("invalid"), 0);
  const element = { ownerDocument: { defaultView: { getComputedStyle: () => ({
    getPropertyValue: token => token === "--motion-feedback" ? ".16s" : "",
  }) } } };
  assert.equal(motionDuration(element, "feedback"), 160);
});

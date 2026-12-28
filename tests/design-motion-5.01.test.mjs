import assert from "node:assert/strict";
import test from "node:test";
import { unmanagedMotion } from "../scripts/design/motion-governance.mjs";

test("motion governance rejects raw values and token fallbacks in timing declarations", () => {
  assert.equal(unmanagedMotion([
    ["animation-duration", "240ms"],
    ["transition", "opacity var(--motion-fast, .15s) var(--ease-standard)"],
    ["transition-timing-function", "cubic-bezier(.2, 0, .5, 1)"],
    ["--drawer-easing", "ease-in-out"],
    ["animation", "spin var(--motion-spinner) steps(2)"],
  ]).length, 5);
});

test("motion governance accepts central tokens and leaves unrelated properties alone", () => {
  assert.deepEqual(unmanagedMotion([
    ["transition", "opacity var(--transition-base)"],
    ["animation", "spin var(--motion-spinner) var(--ease-linear) infinite"],
    ["animation-delay", "var(--motion-ambient-offset)"],
    ["-webkit-transition", "none"],
    ["background-image", "linear-gradient(45deg, #000, #fff)"],
  ]), []);
});

import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const read = path => readFileSync(path, "utf8");
test("4.01 shares the pinned Radix layer with dialogs", () => {
  const pkg = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  assert.equal(pkg.dependencies["@radix-ui/react-dismissable-layer"], "1.1.11");
  assert.equal(lock.packages[""].dependencies["@radix-ui/react-dismissable-layer"], "1.1.11");
  assert.equal(lock.packages["node_modules/@radix-ui/react-dialog"].dependencies["@radix-ui/react-dismissable-layer"], "1.1.11");
  for (const path of ["components/ui/popover.tsx", "components/ui/tooltip.tsx"]) {
    assert.match(read(path), /import \{ DismissableLayer \} from "@radix-ui\/react-dismissable-layer"/);
    assert.match(read(path), /<DismissableLayer asChild/);
    assert.doesNotMatch(read(path), /document\.addEventListener\("(keydown|pointerdown)"/);
  }
});
test("4.01 covers dismissal, focus and nesting", () => {
  assert.match(read("stories/popover.stories.tsx"), /DismissalAndFocus/);
  assert.match(read("stories/overlay.stories.tsx"), /NestedLayerDismissal/);
  assert.match(read("docs/design/CORE-INTERACTIONS.md"), /Bits UI/);
});

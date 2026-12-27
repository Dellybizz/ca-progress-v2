import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { notesButtonCss } from "../scripts/notes/component-foundation.mjs";
const read = path => readFileSync(path,"utf8");

test("the component foundation pins direct shadcn engines and keeps a single styles owner", () => {
  const pkg=JSON.parse(read("package.json"));
  const lock=JSON.parse(read("package-lock.json"));
  for (const [dep,version] of Object.entries({"class-variance-authority":"0.7.1","@radix-ui/react-slot":"1.2.4","@radix-ui/react-tabs":"1.1.13"})) {
    assert.equal(pkg.dependencies[dep],version);
    assert.equal(lock.packages["node_modules/"+dep].version,version);
  }
  assert.match(read("lib/design/component-variants.ts"),/cva\("ui-button"/);
  assert.match(read("components/ui/button.tsx"),/@radix-ui\/react-slot/);
  assert.match(read("components/ui/tabs.tsx"),/@radix-ui\/react-tabs/);
  assert.match(read("components/ui/tabs.tsx"),/forceMount hidden=/);
});

test("the Svelte build consumes the React variant contract and canonical token/stylesheet source", () => {
  const css=notesButtonCss(read("app/styles/tokens.css"),read("app/styles/components.css"));
  assert.match(css,/--color-brand: var\(--accent\)/);
  assert.match(css,/--size-36:/);
  const changed=notesButtonCss(read("app/styles/tokens.css").replace(/--size-36:[^;]+;/,"--size-36: 37px;"),read("app/styles/components.css"));
  assert.match(changed,/--size-36: 37px/);
  assert.match(css,/\.ui-button--primary/);
  assert.doesNotMatch(css,/\.ui-card|\.ui-input-wrap/);
  const build=read("scripts/notes/component-foundation.mjs");
  assert.match(build,/lib\/design\/component-variants\.ts/);
  assert.match(build,/ConfirmDialog/);
  assert.match(build,/RenameDialog/);
  assert.match(read("scripts/build-notes-v2.mjs"),/installNotesComponentFoundation\(source\)/);
  assert.match(read("scripts/notes/ui/Button.svelte"),/data-slot="button"/);
});

test("upstream notices and permanent component source policy exist",()=>{
  for (const name of ["shadcn-ui","shadcn-svelte"]) assert.match(read("docs/design/"+name+"-LICENSE.txt"),/MIT License/);
  assert.match(read("AGENTS.md"),/Design System 3\.01/);
  assert.match(read("DESIGN.md"),/Component foundation — 3\.01/);
});

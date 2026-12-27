import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
const result = await build({entryPoints:["lib/design/selection.ts"],bundle:true,write:false,format:"esm",platform:"node"});
const selection = await import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].text).toString("base64"));
const {collectionFocusIndex:next,collectionTabStop:tabStop,toggleSelection:toggle,extendSelectionFrom:extend} = selection;
test("focus moves within the ordered set, clamps at boundaries and respects direction", () => {
  assert.equal(next({key:"ArrowDown",index:1,length:8,columns:3}),4);
  assert.equal(next({key:"ArrowLeft",index:1,length:8,direction:"rtl"}),2);
  assert.equal(next({key:"PageDown",index:1,length:8,pageSize:6}),7);
  assert.equal(next({key:"Home",index:4,length:8}),0);
  assert.equal(next({key:"End",index:4,length:8}),7);
  assert.equal(next({key:"ArrowLeft",index:0,length:8}),0);
  assert.equal(next({key:"Tab",index:0,length:8}),null);
  assert.equal(next({key:"ArrowDown",index:-1,length:8}),null);
});
test("selection extends and contracts without losing earlier additive choices", () => {
  const keys = ["a","b","c","d","e"];
  let state = toggle({keys:[],anchor:null},"a",keys);
  state = toggle(state,"c",keys);
  state = extend(state,"c","e",keys);
  assert.deepEqual(state.keys,["a","c","d","e"]);
  state = extend(state,"e","d",keys);
  assert.deepEqual(state.keys,["a","c","d"]);
  assert.deepEqual(extend({keys:["a","old"],anchor:"old"},"b","c",keys).keys,["a","b","c"]);
  assert.equal(tabStop(["b","c"],"c",["b"]),"c");
  assert.equal(tabStop(["b","c"],"old",["c"]),"c");
  assert.equal(tabStop([],null),null);
});
test("file manager and shared selection group use the same engine", () => {
  const read = file => readFileSync(file,"utf8");
  assert.match(read("lib/resources/workspace-foundation.ts"),/toggleSelection as toggleFileSelection/);
  for (const path of ["components/resources/file-manager.tsx","components/ui/selection-group.tsx"]) {
    assert.match(read(path),/collectionFocusIndex/);
    assert.match(read(path),/collectionTabStop/);
    assert.match(read(path),/extendSelectionFrom/);
  }
  assert.match(read("components/resources/file-manager.tsx"),/event\.defaultPrevented/);
  assert.match(read("app/(student)/design-system-test/design-system-test.tsx"),/<SelectionGroup/);
});

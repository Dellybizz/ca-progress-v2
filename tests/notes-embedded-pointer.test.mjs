import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {patchNotesPointerInput,patchNotesPointerView} from '../scripts/notes/notes-pointer-compat.mjs';
const fixture = "  private raw: boolean;\n    this.raw = 'onpointerrawupdate' in window;\n    if (hooks.inkTrail?.()) askTrail(el);\n  private ondown = (e: PointerEvent) => {\n    const kind\n    if (kind === 'pen' && this.hooks.inkTrail?.()) askTrail(this.view.live);\n    const list = e.getCoalescedEvents?.();\n    if (e.pointerType !== 'pen' || !tool.trail || !this.hooks.inkTrail?.()) return;\n  private onmove = (e: PointerEvent) => {\n    if\n      if (active.tool.predict && !this.trailing) {\n  private finish(e: PointerEvent, cancel: boolean) {\n    if\n  private onwheel = (e: WheelEvent) => {\n    e.preventDefault();";
test('embedded Notes opts out of shell-level CSS zoom without changing other routes',()=>{
 const css=readFileSync('app/styles/desktop-density.css','utf8');
 assert.match(css,/--desktop-interface-scale: \.9;/);
 assert.match(css,/:root:has\(\.app-shell--floating\):has\(\.notes-v2-workspace\)\s*\{[^}]*--desktop-interface-scale: 1;[^}]*zoom: 1;/s);
});
test('embedded input uses dispatched local pointer events; standalone retains raw/coalesced input',()=>{
 const input=patchNotesPointerInput(fixture);
 assert.match(input,/this\.raw = !this\.embedded && 'onpointerrawupdate' in window/);
 assert.match(input,/this\.embedded \? undefined : e\.getCoalescedEvents/);
 assert.match(input,/!this\.embedded && active\.tool\.predict/);
 assert.match(input,/this\.embedded \|\| e\.pointerType !== 'pen'/);
 assert.equal(input.match(/if \(this\.embedded\) this\.view\.refreshInputBounds\(\);/g)?.length,4);
 const view=patchNotesPointerView('  private measure = () => {');
 assert.match(view,/refreshInputBounds\(\) \{\s*this\.measure\(\);\s*if \(this\.sizeDirty && this\.width > 0 && this\.height > 0\) this\.applySize\(\);/);
 assert.throws(()=>patchNotesPointerInput('upstream changed'),/integration point changed/);
});

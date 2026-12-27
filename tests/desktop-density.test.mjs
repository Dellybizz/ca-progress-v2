import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("Student shell uses one native scale across all routes, including Notes",()=>{
 const css=read("app/styles/desktop-density.css");
 assert.match(read("app/globals.css"),/@import ".\/styles\/desktop-density.css"/);
 assert.match(css,/@media \(min-width: 1200px\) and \(hover: hover\) and \(pointer: fine\)/);
 assert.match(read("app/styles/tokens.css"),/--desktop-interface-scale:\s*1/);
 assert.doesNotMatch(css,/\bzoom\s*:/);
 assert.doesNotMatch(css,/notes-v2-workspace/);
 assert.match(css,/data-progress-workspace[^\n]*height: var\(--interface-viewport-height\)/);
 const community=read("app/(student)/community-preview/preview.module.css");
 assert.match(community,/--community-viewport-height: calc\(var\(--app-viewport-height, 100dvh\) \/ var\(--desktop-interface-scale, 1\)\)/);
 assert.match(community,/height: var\(--community-viewport-height\) !important/);
});
test("Viewport-relative overlays convert measurements to layout pixels",()=>{
 assert.match(read("lib/ui/desktop-density.ts"),/value\/desktopInterfaceScale\(\)/);
 assert.match(read("components/resources/resource-viewport.tsx"),/viewportToLayout\(Math.max\(0,bottom-frame.getBoundingClientRect\(\).top-inset\)\)/);
 assert.match(read("components/resources/file-action-menu.tsx"),/positionFloating\(inside\?anchor:pointReference/);
 assert.match(read("components/notes/note-context-menu.tsx"),/positionFloating\(pointReference\(position.x,position.y/);
});

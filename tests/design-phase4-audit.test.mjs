import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read = path => readFileSync(path,"utf8");
test("Phase 4 uses one shared dismissal owner for the navigation dock",()=>{
 const dock=read("components/shell/floating-navigation.tsx");
 assert.match(dock,/<DismissableLayer asChild/);
 assert.doesNotMatch(dock,/document\.addEventListener\(['"](keydown|pointerdown)/);
});
test("sortable drop requires pointer hit; keyboard remains supported; non-drag fallback exists",()=>{
 const source=read("components/ui/sortable.tsx");
 assert.match(source,/args\.pointerCoordinates \? pointerWithin\(args\) : closestCenter\(args\)/);
 for(const sensor of ["MouseSensor","TouchSensor","KeyboardSensor"])assert.match(source,new RegExp(sensor));
 assert.match(source,/<Icon name="sort"/);
 assert.match(read("stories/sortable.stories.tsx"),/NonDragControls/);
 assert.match(read("stories/sortable.stories.tsx"),/MouseDrop/);
});
test("folder tiles have a scoped tab stop and touch moves require eligible rows",()=>{
 const workspace=read("components/resources/workspace-browser.tsx");
 assert.match(workspace,/collectionTabStop\(folderList/);
 assert.match(workspace,/tabIndex=\{folderTabStop===item\.id\?0:-1\}/);
 assert.match(read("components/resources/file-manager.tsx"),/data-touch-draggable=\{Boolean\(onTouchDragFiles\)&&Boolean\(file\.canManage\)/);
 const gestures=read("components/resources/use-file-gestures.ts");
 assert.match(gestures,/row\?\.dataset\.touchDraggable==='true'/);
 assert.match(gestures,/selected\.some\(id=>!eligible\.has\(id\)\)/);
});
test("every Phase 4 package is governed permanently",()=>{
 for(const file of ["AGENTS.md","DESIGN.md"])for(const doc of ["CORE-INTERACTIONS","POINTER-INTERACTIONS","SELECTION-AND-FOCUS","DRAG-AND-DROP","SWIPE-AND-GESTURES"])assert.ok(read(file).includes(doc),file+" missing "+doc);
});

test("Today only reorders flexible tasks through its existing draft and save path",()=>{
 const today=read("components/planner/today-plan-client.tsx");
 assert.match(today,/<SortableGroup ids=\{organising&&!busyId\?flexibleIds:\[\]\} onMove=\{swapFlexible\}/);
 assert.match(today,/item.status==="planned"&&item.scheduleState==="planned"&&runningTask\?\.itemId!==item.id/);
 assert.match(today,/requestPlanner\(\{ action: "reorder", itemIds \}\)/);
 assert.match(today,/setOrderHistory\(history => \[\.\.\.history, orderIds\]\)/);
});

test("first-party file menus and Progress listboxes use the central dismissal layer",()=>{
 for(const path of ["components/resources/file-action-menu.tsx","components/progress/progress-tracker.tsx"]){
  assert.match(read(path),/<DismissableLayer asChild/);
  assert.doesNotMatch(read(path),/document\.addEventListener\(['"](keydown|pointerdown)/);
 }
});

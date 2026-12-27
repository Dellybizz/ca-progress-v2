import test from 'node:test';
import assert from 'node:assert/strict';
import {nextDockIndicator,visualDockPath,isPlainDockClick,DOCK_INTENT_TIMEOUT} from '../lib/shell/dock-motion.ts';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('a hidden More/Notes indicator never resets to Home or slides from it',()=>{
 const progress={requested:3,index:3,slide:true};
 const notes=nextDockIndicator(progress,-1);
 assert.deepEqual(notes,{requested:-1,index:3,slide:false});
 assert.deepEqual(nextDockIndicator(notes,5),{requested:5,index:5,slide:false});
 assert.deepEqual(nextDockIndicator(progress,1),{requested:1,index:1,slide:true});
});
test('visual click feedback is immediate but actual committed routes supersede it',()=>{
 const intent={from:'/dashboard',to:'/progress'};
 assert.equal(visualDockPath('/dashboard',intent),'/progress');
 assert.equal(visualDockPath('/notes',intent),'/notes');
 assert.equal(visualDockPath('/dashboard',null),'/dashboard');
 const click={defaultPrevented:false,button:0,metaKey:false,ctrlKey:false,shiftKey:false,altKey:false};
 assert.equal(isPlainDockClick(click),true);
 for(const key of ['defaultPrevented','metaKey','ctrlKey','shiftKey','altKey'])assert.equal(isPlainDockClick({...click,[key]:true}),false);
 assert.equal(isPlainDockClick({...click,button:1}),false);
 assert.ok(DOCK_INTENT_TIMEOUT<5000);
});
test('dock animation only uses compositor properties and actual aria-current follows committed route',()=>{
 const css=read('app/styles/floating-navigation.css');
 const component=read('components/shell/floating-navigation.tsx');
 assert.match(css,/transition:transform 220ms/);
 assert.doesNotMatch(css,/transition:left 220ms/);
 assert.match(css,/translate3d\(calc\(var\(--dock-active-index/);
 assert.match(component,/data-selected=\{routeIsActive\(item,visualPath\)\}/);
 assert.match(component,/activeHref=activeNavigationItem\("student",pathname\)\?\.href/);
 assert.match(component,/aria-current=\{item\.href===activeHref/);
 assert.match(component,/setIntent\(item.href===pathname/);
});
test('heavy Progress groups retain every row and skip off-screen browser layout',()=>{
 const css=read('components/progress/progress-preview.module.css');
 const tracker=read('components/progress/progress-tracker.tsx');
 assert.match(css,/content-visibility:auto/);
 assert.match(css,/contain-intrinsic-block-size:auto calc/);
 assert.match(tracker,/--progress-expanded-units":open\?children.length:0/);
 assert.match(tracker,/children.map\(unit=>renderRow\(unit,true\)\)/);
});

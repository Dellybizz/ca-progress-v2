import test from 'node:test';
import assert from 'node:assert/strict';
import {pageTransitionKey,transitionBounds,playPageTransition} from '../lib/shell/page-transition.ts';
const key=(path,query='')=>pageTransitionKey(path,new URLSearchParams(query));
test('route identity covers path, URL-backed tabs and file-manager views but ignores ordinary filters',()=>{
 assert.notEqual(key('/dashboard'),key('/planner/today'));
 assert.notEqual(key('/my-study-files'),key('/my-study-files','tab=shared'));
 assert.notEqual(key('/my-study-files','tab=my'),key('/my-study-files','tab=my&fmView=trash'));
 assert.equal(key('/my-study-files'),key('/my-study-files','tab=my&fmView=all'));
 assert.equal(key('/resources','q=abc'),key('/resources','q=xyz'));
});
test('transition is clipped to the content and excludes persistent navigation',()=>{
 assert.deepEqual(transitionBounds({left:0,top:0,right:1000,bottom:1200},1000,800,92,740),{left:0,top:92,width:1000,height:648});
 assert.equal(transitionBounds({left:0,top:0,right:0,bottom:0},1000,800),null);
});
test('interrupted and completed transitions remove their overlay independently of routing',()=>{
 let timerId=0;const timers=new Map(),layers=new Set();
 const tokenDuration=245;
 const win={innerWidth:1000,innerHeight:800,getComputedStyle(){return {getPropertyValue(name){assert.equal(name,'--motion-base');return tokenDuration+'ms';}};},setTimeout(fn,ms){assert.equal(ms,tokenDuration+60);timers.set(++timerId,fn);return timerId;},clearTimeout(id){timers.delete(id);}};
 const doc={querySelector:()=>null,createElement(){const layer=Object.assign(new EventTarget(),{style:{setProperty(){}},setAttribute(){},remove(){layers.delete(layer);}});return layer;},body:{append(layer){layers.add(layer);}}};
 const content={getBoundingClientRect:()=>({left:0,top:92,right:1000,bottom:800})};
 const cancel=playPageTransition(doc,win,content);
 assert.equal(layers.size,1);cancel();assert.equal(layers.size,0);
 playPageTransition(doc,win,content);
 const layer=[...layers][0];layer.dispatchEvent(new Event('animationend'));assert.equal(layers.size,0);assert.equal(timers.size,0);
 playPageTransition(doc,win,content);[...timers.values()][0]();assert.equal(layers.size,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {beginPageCapture,interruptPageCapture,pageTransitionKey,transitionBounds,playPageTransition,recordPageCommit} from '../lib/shell/page-transition.ts';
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

const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
 let complete;
 const promise = new Promise(resolve => { complete = resolve; });
 return { promise, complete };
};

function fixture() {
 let timerId = 0;
 const timers = new Map(), layers = new Set(), snapshots = [];
 const surface = { isConnected:true, getBoundingClientRect:()=>({left:0,top:92,right:1000,bottom:800,width:1000,height:708}), querySelector:()=>null };
 const media = Object.assign(new EventTarget(), { matches:false });
 const win = Object.assign(new EventTarget(), {
  innerWidth:1000, innerHeight:800, matchMedia:()=>media,
  getComputedStyle:()=>({getPropertyValue:name=>name==="--ease-enter"?"cubic-bezier(0.2, 0, 0.3, 1)":".245s"}),
  setTimeout(fn, ms){timers.set(++timerId,{fn,ms});return timerId;},
  clearTimeout(id){timers.delete(id);},
 });
 const doc = Object.assign(new EventTarget(), {
  visibilityState:"visible", documentElement:{dataset:{}}, fullscreenElement:null,
  querySelector:selector=>selector==="[data-page-transition-content]"?surface:null,
  startViewTransition(update) {
   const finished = deferred();
   const snapshot = { update, finish:finished.complete, skipped:false };
   snapshots.push(snapshot);
   return { ready:Promise.resolve(), updateCallbackDone:Promise.resolve(), finished:finished.promise, skipTransition(){snapshot.skipped=true;} };
  },
  createElement(){return Object.assign(new EventTarget(),{style:{},setAttribute(){},remove(){layers.delete(this);}});},
  body:{append(layer){layers.add(layer);}},
 });
 return {surface, doc, win, media, timers, layers, snapshots};
}

test("a warm link snapshots before the router update and releases on the committed target", async () => {
 const {doc,win,timers,snapshots}=fixture();
 let launches=0;
 recordPageCommit(doc,key("/dashboard"));
 assert.equal(beginPageCapture(doc,win,key("/study"),()=>launches++),false);
 recordPageCommit(doc,key("/study"));
 assert.equal(beginPageCapture(doc,win,key("/dashboard"),()=>launches++),true);
 assert.equal(launches,0);
 assert.equal(doc.documentElement.dataset.nativePageTransition,"");
 const started=snapshots[0].update();
 assert.equal(launches,1);
 assert.equal(recordPageCommit(doc,key("/dashboard")),true);
 await started;
 assert.equal(timers.size,0);
 snapshots[0].finish();
 await tick();
 assert.equal(doc.documentElement.dataset.nativePageTransition,undefined);
});

test("the snapshot deadline releases slow targets and dispatches the router only once", async () => {
 const {doc,win,timers,snapshots}=fixture();
 let launches=0;
 recordPageCommit(doc,key("/dashboard"));
 recordPageCommit(doc,key("/study"));
 assert.equal(beginPageCapture(doc,win,key("/dashboard"),()=>launches++),true);
 const [watchdog]=timers.values();
 assert.ok(watchdog.ms>0&&watchdog.ms<=150);
 watchdog.fn();
 assert.equal(snapshots[0].skipped,true);
 assert.equal(launches,1);
 await snapshots[0].update();
 assert.equal(launches,1);
 assert.equal(recordPageCommit(doc,key("/dashboard")),false);
 assert.equal(doc.documentElement.dataset.nativePageTransition,undefined);
});

test("a later navigation or browser back cancels a capture whose route was never launched", async () => {
 const {doc,win,snapshots}=fixture();
 recordPageCommit(doc,key("/dashboard"));
 recordPageCommit(doc,key("/planner"));
 recordPageCommit(doc,key("/study"));
 const launches=[];
 beginPageCapture(doc,win,key("/dashboard"),()=>launches.push("old"));
 beginPageCapture(doc,win,key("/planner"),()=>launches.push("latest"));
 await snapshots[0].update();
 win.dispatchEvent(new Event("popstate"));
 await snapshots[1].update();
 assert.deepEqual(launches,[]);
 assert.equal(snapshots.every(result=>result.skipped),true);
});

test("redirects release native capture and reduced motion avoids both renderers", async () => {
 const {doc,win,media,surface,snapshots}=fixture();
 recordPageCommit(doc,key("/dashboard"));
 recordPageCommit(doc,key("/study"));
 doc.documentElement.dataset.reduceMotion="true";
 assert.equal(beginPageCapture(doc,win,key("/dashboard"),()=>assert.fail("unexpected navigation")),false);
 assert.equal(playPageTransition(doc,win,surface,()=>assert.fail("unexpected animation")),undefined);
 delete doc.documentElement.dataset.reduceMotion;
 media.matches=true;
 assert.equal(beginPageCapture(doc,win,key("/dashboard"),()=>assert.fail("unexpected navigation")),false);
 media.matches=false;
 beginPageCapture(doc,win,key("/dashboard"),()=>{});
 const update=snapshots[0].update();
 assert.equal(recordPageCommit(doc,key("/planner")),false);
 await update;
 assert.equal(snapshots[0].skipped,true);
 interruptPageCapture(doc);
});

test("the Motion fallback uses the central timing and cleans up on interruption or completion", async () => {
 const {surface,doc,win,layers}=fixture();
 const fades=[];
 const load=async()=>({animate(layer, frames, options){
  assert.deepEqual(frames,{opacity:[.32,0]});
  assert.deepEqual(options,{duration:.245,ease:[.2,0,.3,1]});
  const finished=deferred();
  const fade={cancelled:false,complete:finished.complete};
  fades.push(fade);
  return {then:finished.promise.then.bind(finished.promise),cancel(){fade.cancelled=true;finished.complete();}};
 }});
 const earlyCancel=playPageTransition(doc,win,surface,load);
 earlyCancel();
 await tick();
 assert.equal(layers.size,0);
 const cancel=playPageTransition(doc,win,surface,load);
 await tick();
 assert.equal(layers.size,1);
 cancel();
 await tick();
 assert.equal(layers.size,0);
 assert.equal(fades[0].cancelled,true);
 playPageTransition(doc,win,surface,load);
 await tick();
 fades[1].complete();
 await tick();
 assert.equal(layers.size,0);
});

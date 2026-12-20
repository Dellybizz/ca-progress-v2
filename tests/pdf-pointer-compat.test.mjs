import test from 'node:test';
import assert from 'node:assert/strict';
import {patchPdfPointerBundle} from '../scripts/resources/pdf-pointer-compat.mjs';
const fixture=`function Fse(e, t, n = {}) {
  const r = n.hub ?? null, o = [], s = () => t.setViewportSize({ width: e.clientWidth, height: e.clientHeight }), i = new ResizeObserver(s);
  i.observe(e), s(), o.push(() => i.disconnect());
  let a = null;
  const sample = (g) => {
    const v = e.getBoundingClientRect(), S = { x: g.clientX - v.left, y: g.clientY - v.top };
    return {point:S,size:t.size};
  };
  const gesture = (Z, fe) => {
    const Fe = e.getBoundingClientRect();
    return { x: Z - Fe.left, y: fe - Fe.top };
  };
 return {sample,gesture,dispose:()=>o.forEach(fn=>fn())};
}`;
test('PDF stage refreshes synchronously after resize and normalizes CSS scale',()=>{
 const stage=Object.assign(new EventTarget(),{clientWidth:800,clientHeight:600,ownerDocument:new EventTarget(),getBoundingClientRect:()=>({left:70,top:100,width:400,height:300})});
 let resizeCount=0;
 const viewport={setViewportSize(size){this.size=size;resizeCount++;}};
 const observer=class {observe(){} disconnect(){}};
 const bind=new Function('ResizeObserver',patchPdfPointerBundle(fixture)+';return Fse;')(observer);
 const input=bind(stage,viewport);
 assert.deepEqual(input.sample({clientX:170,clientY:175}),{point:{x:200,y:150},size:{width:800,height:600}});
 stage.clientWidth=1000;stage.clientHeight=800;
 assert.deepEqual(input.sample({clientX:170,clientY:175}),{point:{x:250,y:200},size:{width:1000,height:800}});
 assert.deepEqual(input.gesture(170,175),{x:250,y:200});
 assert.equal(resizeCount,2);
 stage.clientWidth=1200;stage.ownerDocument.dispatchEvent(new Event('fullscreenchange'));
 assert.equal(viewport.size.width,1200);
 input.dispose();stage.clientWidth=1400;stage.ownerDocument.dispatchEvent(new Event('fullscreenchange'));
 assert.equal(viewport.size.width,1200);
});
test('patch rejects unexpected vendor versions and double application',()=>{
 assert.throws(()=>patchPdfPointerBundle('different bundle'),/Unexpected EmbedPDF/);
 assert.throws(()=>patchPdfPointerBundle(patchPdfPointerBundle(fixture)),/Unexpected EmbedPDF/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPhotoPreviewCache} from '../lib/resources/photo-preview-cache.ts';
const image=(n=4)=>new Blob([new Uint8Array(n)],{type:'image/png'});
test('same authenticated account and verified revision reuse the exact bytes',()=>{
 const cache=createPhotoPreviewCache(),blob=image();
 cache.put('student','photo','r1',blob);
 assert.equal(cache.get('student','photo','r1'),blob);
 assert.equal(cache.get('student','photo','r2'),undefined);
 assert.equal(cache.get('student','photo','r1'),undefined);
 cache.put('student','photo','r2',blob);assert.equal(cache.get('other','photo','r2'),undefined);
 assert.equal(cache.get('student','photo','r2'),undefined);
});
test('photo cache is bounded, expires and can invalidate blocked or retried files',()=>{
 let time=0;const cache=createPhotoPreviewCache(()=>time,8,2,100);const blob=image();
 cache.put('student','a','r1',blob);cache.put('student','b','r1',blob);
 assert.equal(cache.get('student','a','r1'),blob);
 cache.put('student','c','r1',blob);
 assert.equal(cache.get('student','b','r1'),undefined);
 assert.equal(cache.get('student','a','r1'),blob);
 cache.invalidate('student','a');assert.equal(cache.get('student','a','r1'),undefined);
 time=100;assert.equal(cache.get('student','c','r1'),undefined);
 cache.put('student','huge','r1',image(9));assert.equal(cache.get('student','huge','r1'),undefined);
 cache.put('student','text','r1',new Blob(['text'],{type:'text/plain'}));assert.equal(cache.get('student','text','r1'),undefined);
});
test('fresh authenticated metadata is checked before cached bytes and slow loads show only a delayed status spinner',()=>{
 const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const preview=read('components/resources/resource-preview.tsx');
 assert.ok(preview.indexOf("fetch('/api/resources/'+encodeURIComponent(id)+'/preview?text=1'")<preview.indexOf('photoPreviewCache.get(owner,id,info.revision)'));
 assert.ok(preview.indexOf("if(info.downloadOnly)")<preview.indexOf('photoPreviewCache.get(owner,id,info.revision)'));
 assert.match(preview,/if\(!blob\)\{\s*const imageResponse=await fetch/);
 assert.match(preview,/if\(retry>0\)photoPreviewCache.invalidate/);
 assert.match(preview,/if\(url\)revokePreviewSource\(url\)/);
 for(const path of ['components/viewers/universal-photo-viewer.tsx','components/resources/photo-file-dialog.tsx']){
  assert.doesNotMatch(read(path),/Opening photo…/);
  assert.match(read(path),/UniversalPhotoViewer|ViewerState loadingLabel="Loading photo"/);
 }
 assert.match(read('components/viewers/viewer-chrome.tsx'),/role="status" aria-label=\{loadingLabel\}/);
 assert.match(read('app/styles/workspace-presentation.css'),/ca-photo-spinner-reveal var\(--motion-micro\) var\(--ease-enter\) var\(--motion-reveal-delay\) both/);
});

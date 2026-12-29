import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initialPhotoPose,fitScale,fitPhoto,zoomPhoto,rotatePhoto,clampPose,canPan} from '../lib/resources/photo-geometry.ts';
const image={width:2400,height:1200},stage={width:900,height:600};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('fit uses the real stage, centers the original and never upscales small images',()=>{
 const fit=fitPhoto(initialPhotoPose,image,stage);
 close(fit.scale,(900-48)/2400);assert.equal(fit.x,0);assert.equal(fit.y,0);assert.equal(canPan(fit,image,stage),false);
 assert.equal(fitScale({width:90,height:100},stage),1);
 const phone={width:320,height:500};
 const portrait=rotatePhoto(fit,image,phone,90);
 assert.equal(portrait.rotation,90);assert.ok(image.width*portrait.scale<=phone.height);assert.ok(image.height*portrait.scale<=phone.width);
});
test('zoom and pinch preserve the anchored image point when bounds permit',()=>{
 const fit=fitPhoto(initialPhotoPose,image,stage);
 const start=zoomPhoto(fit,image,stage,1);
 const anchor={x:120,y:70},target={x:155,y:85};
 const zoomed=zoomPhoto(start,image,stage,2,anchor,target);
 close((anchor.x-start.x)/start.scale,(target.x-zoomed.x)/zoomed.scale);
 close((anchor.y-start.y)/start.scale,(target.y-zoomed.y)/zoomed.scale);
 assert.equal(canPan(zoomed,image,stage),true);
});
test('panning clamps on every axis and fit and actual size remain correct after rotation',()=>{
 const pose=zoomPhoto(initialPhotoPose,image,stage,2);
 const pan=clampPose({...pose,x:999999,y:-999999},image,stage);
 close(pan.x,(image.width*2-stage.width)/2);
 close(pan.y,-(image.height*2-stage.height)/2);
 const rotated=rotatePhoto(pan,image,stage,90);
 assert.equal(rotated.rotation,90);assert.ok(Math.abs(rotated.x)<=(image.height*2-stage.width)/2);
 const fitted=fitPhoto(rotated,image,stage);assert.equal(fitted.rotation,90);assert.equal(fitted.x,0);assert.equal(fitted.y,0);
 const actual=zoomPhoto(fitted,image,stage,1);assert.equal(actual.scale,1);
 assert.equal(rotatePhoto(rotated,image,stage,-90).rotation,0);
});
test('full and compact photo surfaces share one image and one same-element fullscreen session',()=>{
 const viewer=read('components/viewers/universal-photo-viewer.tsx');
 assert.equal((viewer.match(/<img\b/g)||[]).length,1);
 assert.match(viewer,/useViewerFullscreen\(host\)/);
 const fullscreen=read('components/viewers/use-viewer-fullscreen.ts');
 assert.match(fullscreen,/host\.current\.requestFullscreen\(\)/);
 assert.match(fullscreen,/setExpanded\(true\)/);assert.match(viewer,/ResizeObserver/);assert.match(viewer,/setPointerCapture/);assert.match(viewer,/pointerId/);
 assert.doesNotMatch(viewer,/photoswipe|viewerjs|dynamic import|createPortal/i);
 const page=read('components/resources/resource-preview.tsx');
 assert.match(page,/if\(photoOverlay\|\|photo\)return <UniversalPhotoViewer/);assert.match(page,/ownerActions=\{download\}/);assert.match(page,/state\.canManage\?<a/);
 assert.match(read('components/resources/media-surface.tsx'),/UniversalPhotoViewer source=\{source\} title=\{title\} compact/);
 const css=read('app/styles/workspace-presentation.css');
 assert.match(css,/\.ca-viewer-shell:fullscreen/);assert.doesNotMatch(css,/viewer-container|ca-photo-viewer-stage/);
 const layout=read('app/layout.tsx'),pkg=read('package.json');
 assert.doesNotMatch(layout,/photoswipe|viewerjs/);assert.doesNotMatch(pkg,/photoswipe|viewerjs|viewers:photo:prepare/);
});

test('file workspace opens photos in a contextual dialog without changing the route',()=>{
 const manager=read('components/resources/file-manager.tsx');
 assert.match(manager,/file.kind==='image'&&file.key.startsWith\('upload:'\).*?setPhotoFile\(file\);return;/);
 assert.match(manager,/if\(photoFile\)return;/);
 assert.match(manager,/<PhotoFileDialog .*?onClose=\{\(\)=>setPhotoFile\(null\)\}/);
 const dialog=read('components/resources/photo-file-dialog.tsx');
 assert.match(dialog,/element.showModal\(\)/);
 assert.match(dialog,/onCancel=/);assert.match(dialog,/photoOverlay onClosePhoto=/);
 assert.doesNotMatch(dialog,/router\.|location\.href/);
 assert.match(read('components/resources/resource-preview.tsx'),/photoMismatch\?'':state.source/);
 assert.match(read('app/styles/workspace-presentation.css'),/\.ca-photo-dialog::backdrop/);
});

test('photo browsing stays inside the current filtered order and uses one animated dialog',()=>{
 const manager=read('components/resources/file-manager.tsx'),dialog=read('components/resources/photo-file-dialog.tsx'),css=read('app/styles/workspace-presentation.css');
 assert.match(manager,/const gallery=\[...groups.values\(\)\].flat\(\).filter/);
 assert.match(manager,/files=\{photoGallery\}/);
 assert.match(dialog,/key=\{current.key\}/);
 assert.match(dialog,/onKeyDownCapture=\{keyboard\}/);
 assert.match(dialog,/ca-photo-v2-stage\[data-pan=true\]/);
 assert.match(dialog,/next<0\|\|next>=files.length/);
 assert.match(dialog,/onAnimationEnd=/);
 assert.match(dialog,/motionDuration\(dialog.current\?\?document.documentElement,"base"\)/);
 assert.match(dialog,/closingRef.current/);
 assert.match(dialog,/motionMode\(document\)!=="full"/);
 assert.match(css,/ca-photo-dialog-in var\(--motion-surface\)/);
 assert.match(css,/ca-photo-dialog-out var\(--motion-base\)/);
 assert.match(css,/ca-photo-backdrop-out var\(--motion-base\)/);
});

test('photos use the same header, vertical sidebar and loading UI in every presentation',()=>{
 const css=read('app/styles/workspace-presentation.css'),viewer=read('components/viewers/universal-photo-viewer.tsx');
 assert.match(css,/\.ca-photo-dialog \{[^}]*inset:0[^}]*height:100dvh/);
 assert.match(css,/\.ca-photo-dialog::backdrop \{background:rgb\(0 0 0 \/ \.91\)/);
 assert.match(viewer,/<ViewerHeader/);
 assert.match(viewer,/<ViewerSidebar label="Photo tools">/);
 assert.match(viewer,/<ViewerZoomControls/);
 assert.doesNotMatch(viewer,/contextual&&toolbar|!contextual&&toolbar/);
 assert.doesNotMatch(css,/\.ca-photo-v2--contextual/);
 assert.match(read('components/resources/photo-file-dialog.tsx'),/fallback=\{<UniversalPhotoViewer source=""/);
});
test('contextual viewer opens at its previous smaller size and expands without remounting the photo',()=>{
 const dialog=read('components/resources/photo-file-dialog.tsx'),css=read('app/styles/workspace-presentation.css'),viewer=read('components/viewers/universal-photo-viewer.tsx');
 assert.match(dialog,/data-windowed="true"/);
 assert.doesNotMatch(dialog,/windowAction|setWindowed/);
 assert.match(dialog,/key=\{current.key\}/);
 assert.doesNotMatch(dialog,/key=\{windowed\}/);
 assert.match(css,/\.ca-photo-dialog\[data-windowed=true\] \{width:min\(1050px/);
 assert.match(css,/height:min\(760px,calc\(100dvh - 100px\)\)/);
 assert.doesNotMatch(viewer,/windowAction/);
 assert.match(viewer,/<ViewerFullscreenButton active=\{fullscreen\|\|expanded\}/);
});

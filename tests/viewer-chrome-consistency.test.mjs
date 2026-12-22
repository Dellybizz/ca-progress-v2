import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('non-video viewers share canonical header and fullscreen with exactly one fullscreen action',()=>{
 for(const name of ['pdf','photo','document','spreadsheet']){
  const viewer=read('components/viewers/universal-'+name+'-viewer.tsx');
  assert.match(viewer,/<ViewerHeader /);
  assert.match(viewer,/useViewerFullscreen\(/);
  assert.equal((viewer.match(/<ViewerFullscreenButton\b/g)||[]).length,1);
  assert.match(viewer,/<ViewerState /);
 }
 const css=read('app/styles/workspace-presentation.css');
 assert.match(css,/\.ca-viewer-sidebar \{[^}]*width:var\(--ca-viewer-sidebar-width\)[^}]*padding:var\(--ca-viewer-sidebar-inset\) 2px/);
 assert.match(css,/\.ca-viewer-tool \{[^}]*width:var\(--ca-viewer-tool-size\);height:var\(--ca-viewer-tool-size\)/);
 assert.doesNotMatch(css,/\.ca-photo-v2--contextual/);
});
test('uploaded quick and full previews use the same verified metadata and owner controls',()=>{
 const quick=read('components/resources/quick-file-preview.tsx'),route=read('components/resources/resource-preview.tsx');
 assert.match(quick,/<ResourcePreview .*? compact restoreHref=/);
 assert.doesNotMatch(quick,/fetch\(|quickPreviewData/);
 assert.match(route,/info.canManage===true/);
 assert.match(route,/photoPreviewCache\.get\(owner,id,info.revision\)/);
 assert.match(route,/<UniversalDocumentViewer .*?ownerActions=/);
 assert.match(route,/const download=state\.canManage\?/);
});
test('video shares only applicable file chrome, not document zoom or a duplicate fullscreen control',()=>{
 const video=read('components/viewers/universal-video-viewer.tsx');
 assert.match(video,/mode==='file'\|\|close/);
 assert.match(video,/<ViewerHeader /);
 assert.doesNotMatch(video,/<ViewerSidebar|<ViewerZoomControls|<ViewerFullscreenButton/);
 assert.match(video,/createElement\('video-skin'\)/);
 const document=read('components/viewers/universal-document-viewer.tsx');
 assert.match(document,/<article[^>]*>\{text\}<\/article>/);
 assert.doesNotMatch(document,/dangerouslySetInnerHTML|<iframe/);
});

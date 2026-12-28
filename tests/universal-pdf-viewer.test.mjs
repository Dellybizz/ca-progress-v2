import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('web PDF entry point uses the same self-hosted upstream viewer',()=>{
 const adapter=read('components/resources/pdf-preview.tsx');
 const viewer=read('components/viewers/universal-pdf-viewer.tsx');
 assert.match(adapter,/<UniversalPdfViewer/);
 assert.doesNotMatch(adapter,/<Reader|ViewerSwitch|onCompatibility|pdfjs/);
 assert.doesNotMatch(viewer,/onCompatibility|compatibility viewer/);
 assert.match(viewer,/The PDF viewer could not start/);
 assert.match(read('lib/resources/pdf-viewer-loader.ts'),/\/viewers\/pdf\/3\.6\.0-cp-pointer1\/embedpdf\.js/);
 assert.match(viewer,/createElement\('embedpdf-viewer'\)/);
 assert.match(viewer,/documents:\[\{src:source/);
 assert.match(viewer,/documentId!==source/);
 assert.match(viewer,/getActiveId\(\)!==source/);
 assert.doesNotMatch(viewer,/https:\/\//);
});
test('deployment includes integrity checked upstream release, pointer patch and license',()=>{
 const preparation=read('scripts/resources/prepare-embedpdf-assets.mjs');
 assert.match(preparation,/sha512-tdbEsqU8m8/);
 assert.match(preparation,/actual!==integrity/);
 assert.match(preparation,/cp\(join\(pkg,'dist'\),staging/);
 assert.match(preparation,/patchPdfPointerBundle/);
 assert.match(preparation,/copyFile\(join\(pkg,'LICENSE'\)/);
 assert.match(read('scripts/resources/prepare-preview-assets.mjs'),/prepare-embedpdf-assets/);
});

test('PDF uses the same surface during metadata loading, errors and ready state',()=>{
 const preview=read('components/resources/resource-preview.tsx');
 const viewer=read('components/viewers/universal-pdf-viewer.tsx');
 assert.match(preview,/if\(pdf\)return <FullscreenPdfPreview source=\{state.error\?'':state.source\?\?''\}/);
 assert.match(preview,/sourceError=\{state.error\}/);
 assert.match(preview,/onSourceRetry=\{retryPreview\}/);
 assert.match(viewer,/if\(!container\|\|!source\)return/);
 assert.match(viewer,/!ready&&!error&&!sourceError/);
 assert.match(viewer,/<ViewerState loadingLabel="Loading PDF" error=/);
 assert.doesNotMatch(preview,/ca-pdf-reader|ca-pdf-toolbar|ca-pdf-more/);
 assert.doesNotMatch(read('app/styles/phase7.css'),/\.ca-pdf-reader|\.ca-pdf-toolbar|\.ca-other-fullscreen\{background:#/);
});

test('PDF file previews retain the file workspace and use a single contextual PDF engine',()=>{
 const manager=read('components/resources/file-manager.tsx'),dialog=read('components/resources/pdf-file-dialog.tsx'),preview=read('components/resources/resource-preview.tsx');
 assert.match(manager,/file.kind==='pdf'&&file.key.startsWith\('upload:'\).*?setPdfFile\(file\);return;/);
 assert.match(manager,/if\(pdfFile\)return;/);
 assert.match(dialog,/<PdfPreviewDialog/);
 assert.match(dialog,/pdfOverlay pdfClose=\{close\}/);
 assert.match(preview,/if\(pdfOverlay\)return <PdfPreview source=\{state.error\|\|pdfMismatch\?'':state.source\?\?''\}/);
 assert.ok(preview.indexOf('if(pdfOverlay)')<preview.indexOf('if(photoOverlay||photo)'));
 assert.match(preview,/canManage=\{state.canManage===true\}/);
});
test('PDF preview sizing is independent of engine fullscreen and preserves the mounted reader',()=>{
 const shell=read('components/resources/pdf-preview-dialog.tsx'),css=read('app/styles/workspace-presentation.css'),viewer=read('components/viewers/universal-pdf-viewer.tsx');
 assert.match(shell,/data-windowed="true"/);
 assert.doesNotMatch(shell,/windowAction|setWindowed/);
 assert.match(shell,/element.showModal\(\)/);
 assert.match(shell,/if\(!document.fullscreenElement&&[^\n]*requestClose\(\)/);
 assert.doesNotMatch(shell,/key=\{windowed\}|ArrowLeft|ArrowRight/);
 assert.match(css,/\.ca-pdf-dialog\[data-windowed=true\]\{width:min\(1200px/);
 assert.match(css,/\.ca-pdf-dialog\s*\{[^}]*background:var\(--color-surface\)/);
 assert.match(css,/\.ca-pdf-dialog\[open\]\{display:flex;animation:ca-pdf-dialog-in/);
 assert.doesNotMatch(viewer,/windowAction/);
 assert.match(viewer,/useViewerFullscreen\(presentation\)/);
 assert.match(read('components/viewers/use-viewer-fullscreen.ts'),/host.current.requestFullscreen\(\)/);
 assert.match(viewer,/<ViewerFullscreenButton active=\{fullscreen\|\|expanded\}/);
 const effect=viewer.match(/\},\[source,filename,title,startingPage,canManage,retry\]\);/);
 assert.ok(effect,'window state never participates in the PDF engine effect');
 assert.match(read('components/viewers/pdf-loading-stage.tsx'),/aria-label="Loading PDF"/);
});
test('official resource reading retains paper/answer switching and history in the shared preview shell',()=>{
 const reader=read('components/resources/curated-library.tsx');
 assert.match(reader,/<PdfPreviewDialog title=\{active.title\} onClose=\{closeReader\}/);
 assert.match(reader,/close=\{close\}/);
 assert.match(reader,/window.history.pushState/);
 assert.match(reader,/window.history.replaceState/);
 assert.match(reader,/window.history.back\(\)/);
 assert.match(reader,/documentPages.current.set/);
});


test('PDF startup warms only public viewer assets before metadata and reserves an inert sidebar',()=>{
 const loader=read('lib/resources/pdf-viewer-loader.ts'),viewer=read('components/viewers/universal-pdf-viewer.tsx'),manager=read('components/resources/file-manager.tsx'),pending=read('components/viewers/pdf-loading-stage.tsx');
 assert.match(loader,/let pending:Promise<void>/);
 assert.match(loader,/if\(!pending\)/);
 assert.match(loader,/pending=undefined;throw error/);
 assert.doesNotMatch(loader,/\/api\/resources/);
 assert.match(loader,/fetch\(pdfViewerWasm,\{cache:'force-cache'/);
 assert.match(manager,/warmPdfRuntime\(\);setPdfFile\(file\)/);
 assert.match(viewer,/useEffect\(\(\)=>\{warmPdfRuntime\(\);\},\[\]\)/);
 assert.match(viewer,/await loadPdfViewer\(\)/);
 assert.match(pending,/ca-pdf-loading-sidebar/);
 assert.doesNotMatch(pending,/<button|onClick/);
 assert.match(read('components/resources/pdf-file-dialog.tsx'),/<PdfPreview source="" title=\{file.name\}/);
});
test('photo controls reuse the PDF icon paths without importing the PDF module',()=>{
 const icons=read('config/assets/icon-catalog.json'),adapter=read('components/viewers/viewer-icon.tsx'),photo=read('components/viewers/universal-photo-viewer.tsx');
 for(const name of ['zoomIn','zoomOut','fitToPage','rotateClockwise','rotateCounterClockwise','fullscreen','fullscreenExit'])assert.match(icons,new RegExp('"'+name+'"'));
 assert.match(photo,/<ViewerZoomControls/);
 assert.match(read('components/viewers/viewer-chrome.tsx'),/ViewerTool name="zoomIn"/);
 assert.match(read('components/viewers/viewer-chrome.tsx'),/ViewerTool name="zoomOut"/);
 assert.doesNotMatch(adapter,/import\(|loadPdfViewer|warmPdfViewer/);
 assert.match(adapter,/<Icon name=/);
});

test('loading sidebar shares the actual EmbedPDF geometry, icon order, and theme',()=>{
 const css=read('app/styles/workspace-presentation.css'),pending=read('components/viewers/pdf-loading-stage.tsx'),viewer=read('components/viewers/universal-pdf-viewer.tsx');
 assert.match(css,/--ca-viewer-sidebar-width:var\(--size-44\);--ca-viewer-tool-size:var\(--size-32\);--ca-viewer-sidebar-inset:var\(--size-16\)/);
 assert.match(pending,/ca-viewer-sidebar ca-pdf-loading-sidebar/);
 assert.match(css,/\.ca-pdf-loading-slot\{[^}]*width:var\(--ca-viewer-tool-size\);height:var\(--ca-viewer-tool-size\)/);
 assert.match(css,/\.ca-pdf-loading-start,[^}]*gap:var\(--ca-viewer-gap\)/);
 assert.match(css,/--ca-viewer-zoom-width:var\(--size-38\);--ca-viewer-zoom-gap:3px;--ca-viewer-zoom-inset:var\(--size-4\)/);
 assert.match(pending,/ca-viewer-zoom-group ca-pdf-loading-zoom/);
 assert.match(css,/\.ca-pdf-loading-percent\{height:24px/);
 assert.match(pending,/name="sidebar"\/><Slot name="viewSettings"/);
 assert.match(pending,/name="chevronDown"\/><Slot name="zoomOut"\/><Slot name="zoomIn"/);
 assert.match(pending,/canManage&&/);
 assert.match(viewer,/<PdfLoadingStage canManage=\{canManage===true\}/);
 assert.match(css,/--ca-pdf-toolbar-surface:var\(--viewer-toolbar-surface\)/);
 assert.match(read('app/styles/tokens.css'),/--viewer-toolbar-surface:\s*#1f2937/);
});
test('both viewers have a single shared fullscreen control with a PDF icon',()=>{
 const control=read('components/viewers/viewer-fullscreen-button.tsx');
 assert.match(control,/name=\{active\?'fullscreenExit':'fullscreen'\}/);
 assert.match(control,/<ViewerTool\b[^>]*pressed=\{active\}/);
 assert.match(read('components/viewers/viewer-chrome.tsx'),/aria-pressed=\{pressed\}/);
 for(const path of ['universal-pdf-viewer.tsx','universal-photo-viewer.tsx']){
  const source=read('components/viewers/'+path);
  assert.equal((source.match(/<ViewerFullscreenButton\b/g)||[]).length,1);
  assert.doesNotMatch(source,/windowAction|setWindowed/);
 }
});

test('every PDF surface uses the same viewer header, toolbar configuration and loading state',()=>{
 const viewer=read('components/viewers/universal-pdf-viewer.tsx'),quick=read('components/resources/quick-file-preview.tsx'),pending=read('components/viewers/pdf-loading-stage.tsx'),css=read('app/styles/workspace-presentation.css');
 assert.doesNotMatch(viewer,/hasCloseControl|close&&<>/);
 assert.match(viewer,/layout.place\('main','start'\)\s*\.remove\(\['document:download','document:print','view:fullscreen'\]/);
 assert.match(viewer,/<ViewerHeader title=\{filename\|\|title\}/);
 assert.match(quick,/<ResourcePreview .*? compact restoreHref=/);
 assert.doesNotMatch(pending,/contextual/);
 assert.match(css,/\.ca-viewer-header \{[^}]*background:#171a1f/);
 assert.doesNotMatch(css,/\.ca-pdf-dialog \.ca-universal-pdf-header,|\.ca-pdf-fullscreen \.ca-universal-pdf-header/);
});

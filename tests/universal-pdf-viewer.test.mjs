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
 assert.match(viewer,/Retry PDF viewer/);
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
 assert.match(viewer,/sourceError&&<div className="ca-universal-pdf-status"/);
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
 assert.match(viewer,/presentation.current.requestFullscreen\(\)/);
 assert.match(viewer,/name=\{fullscreen\|\|expanded\?"fullscreenExit":"fullscreen"\}/);
 const effect=viewer.match(/\},\[source,filename,title,startingPage,canManage,hasCloseControl,retry\]\);/);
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
 assert.doesNotMatch(loader,/\/api\/resources|fetch\(/);
 assert.match(manager,/warmPdfViewer\(\);setPdfFile\(file\)/);
 assert.match(viewer,/useEffect\(\(\)=>\{warmPdfViewer\(\);\},\[\]\)/);
 assert.match(viewer,/await loadPdfViewer\(\)/);
 assert.match(pending,/ca-pdf-loading-sidebar/);
 assert.doesNotMatch(pending,/<button|onClick/);
 assert.match(read('components/resources/pdf-file-dialog.tsx'),/<PdfLoadingStage\/>/);
});
test('photo controls reuse the PDF icon paths without importing the PDF module',()=>{
 const icons=read('components/viewers/viewer-icon.tsx'),photo=read('components/viewers/universal-photo-viewer.tsx');
 for(const name of ['zoomIn','zoomOut','fitToPage','rotateClockwise','rotateCounterClockwise','fullscreen','fullscreenExit'])assert.match(icons,new RegExp('"'+name+'"'));
 assert.match(photo,/ViewerIcon name="zoomIn"/);
 assert.match(photo,/ViewerIcon name="zoomOut"/);
 assert.doesNotMatch(icons,/import\(|loadPdfViewer|warmPdfViewer/);
});

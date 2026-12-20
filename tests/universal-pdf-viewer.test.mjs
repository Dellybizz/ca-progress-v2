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
 assert.match(viewer,/\/viewers\/pdf\/3\.6\.0-cp-pointer1\/embedpdf\.js/);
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

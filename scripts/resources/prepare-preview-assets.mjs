import {copyFile,cp,mkdir} from 'node:fs/promises';
await mkdir('public/resource-preview',{recursive:true});
await copyFile('node_modules/pdfjs-dist/build/pdf.min.mjs','public/resource-preview/pdfjs.mjs');
await copyFile('docs/academic-content/spec/submission-v1.json','public/resource-preview/academic-submission-v1.json');
await cp('node_modules/pdfjs-dist/wasm','public/resource-preview/wasm',{recursive:true});
await copyFile('node_modules/pdfjs-dist/build/pdf.worker.min.mjs','public/resource-preview/pdf.worker.min.mjs');

await import('./prepare-embedpdf-assets.mjs');

await import('./prepare-videojs-assets.mjs').then(({prepareVideoAssets})=>prepareVideoAssets());

await import('./prepare-spreadsheet-assets.mjs').then(({prepareSpreadsheetAssets})=>prepareSpreadsheetAssets());

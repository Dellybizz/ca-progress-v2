import {copyFile,mkdir} from 'node:fs/promises';
await mkdir('public/resource-preview',{recursive:true});
await copyFile('node_modules/unpdf/dist/pdfjs.mjs','public/resource-preview/pdfjs.mjs');
await copyFile('docs/academic-content/spec/submission-v1.json','public/resource-preview/academic-submission-v1.json');

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {isSpreadsheetMime} from '../lib/resources/media-kind.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const adapter=vm.runInNewContext(read('public/viewers/spreadsheet/workbook.js')+'\nworkbookOptions');
const encode_cell=({r,c})=>String.fromCharCode(65+c)+(r+1);
const fake=(sheet,names=['Income'],hidden=[])=>({read:()=>({SheetNames:names,Sheets:Object.fromEntries(names.map(n=>[n,sheet])),Workbook:{Sheets:hidden.map(Hidden=>({Hidden}))}}),utils:{decode_range:()=>({s:{r:0,c:0},e:sheet.end||{r:1,c:1}}),encode_cell}});
test('adapter preserves formatted values and native geometry; no imported HTML or formula evaluation',()=>{
 const sheet={'A1':{v:1000,w:'1,000.00'},'B1':{v:'<script>alert(1)</script>',h:'<script>alert(1)</script>'},'A2':{v:2,f:'1+1'},'!merges':[{s:{r:1,c:0},e:{r:1,c:1}}],'!cols':[{wpx:190}]};
 const result=adapter(fake(sheet),new ArrayBuffer(1));
 const w=result.worksheets[0];assert.equal(w.data[0][0],'1,000.00');assert.equal(w.data[1][0],'2');assert.equal(w.data[0][1],'<script>alert(1)</script>');
 assert.deepEqual([...w.mergeCells.A2],[2,1]);assert.equal(w.columns[0].width,190);assert.equal(w.editable,false);assert.equal(w.allowInsertRow,false);
});
test('hidden worksheets omitted and pathological workbook sizes rejected',()=>{
 assert.equal(adapter(fake({},['A','B'],[0,1]),new ArrayBuffer(1)).worksheets.length,1);
 assert.throws(()=>adapter(fake({end:{r:999999,c:999999}}),new ArrayBuffer(1)),/cell budget/);
 assert.throws(()=>adapter(fake({},Array.from({length:31},(_,i)=>String(i))),new ArrayBuffer(1)),/too many/);
 assert.equal(adapter(fake({end:{r:5000,c:1}}),new ArrayBuffer(1)).limited,true);
});
test('only currently inspected workbook MIME gets native preview; existing authorization remains',()=>{
 assert.equal(isSpreadsheetMime('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),true);
 assert.equal(isSpreadsheetMime('text/csv'),false);assert.equal(isSpreadsheetMime('application/octet-stream'),false);
 const access=read('app/api/resources/[id]/access/route.ts');
 assert.match(access,/spreadsheet&&\(!inspected.*?!revision.*?size>10\*1024\*1024/);
 assert.ok(access.indexOf('!isFileOwner(row.owner_user_id,identity.id)')<access.indexOf('const spreadsheet='));
 const viewer=read('components/viewers/universal-spreadsheet-viewer.tsx');
 assert.match(viewer,/sandbox="allow-scripts"/);assert.match(viewer,/event.origin!=='null'/);assert.match(viewer,/canManage===true&&ownerActions/);
 assert.equal((viewer.match(/<ViewerFullscreenButton\b/g)||[]).length,1);
 const renderer=read('public/viewers/spreadsheet/viewer.js');
 assert.match(renderer,/parseFormulas:false,parseHTML:false/);assert.match(renderer,/allowExport:false/);
 assert.match(read('public/viewers/spreadsheet/index.html'),/connect-src 'none'/);
 assert.match(read('components/resources/resource-preview.tsx'),/if\(spreadsheet\)return <UniversalSpreadsheetViewer/);
});
test('upstream libraries are versioned and licensed build assets, not external browser requests',()=>{
 const prep=read('scripts/resources/prepare-spreadsheet-assets.mjs');
 assert.match(prep,/jspreadsheet-ce.*5\.0\.4/);assert.match(prep,/cdn\.sheetjs\.com\/xlsx-0\.20\.3/);
 assert.match(prep,/packed.integrity/);assert.match(prep,/Missing upstream license/);
 assert.match(read('scripts/resources/prepare-preview-assets.mjs'),/prepareSpreadsheetAssets/);
});

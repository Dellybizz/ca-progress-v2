import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {inflateRawSync,inflateSync} from 'node:zlib';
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
test('only inspected supported spreadsheet MIME gets native preview; existing authorization remains',()=>{
 assert.equal(isSpreadsheetMime('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),true);
 assert.equal(isSpreadsheetMime('text/csv'),true);assert.equal(isSpreadsheetMime('application/vnd.oasis.opendocument.spreadsheet'),true);assert.equal(isSpreadsheetMime('application/vnd.ms-excel'),false);assert.equal(isSpreadsheetMime('application/octet-stream'),false);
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
test('native metadata options keep formula text separate from grid values',()=>{
 const result=adapter(fake({'A1':{t:'n',v:450,w:'₹450',f:'SUM(B1:B2)',s:{patternType:'solid',fgColor:{rgb:'FFAA00'}}},'B1':{t:'s',v:'<b>literal</b>',s:{patternType:'solid',fgColor:{rgb:'red;background:url(https://example.test)'}}},'!rows':[{hpt:24}]}),new ArrayBuffer(1));
 const worksheet=result.worksheets[0];assert.equal(worksheet.data[0][0],'₹450');assert.equal(result.details[0].formulas.A1,'=SUM(B1:B2)');assert.equal(worksheet.rows[0].height,32);assert.match(worksheet.style.A1,/background-color:#FFAA00/);assert.equal(worksheet.style.B1,undefined);assert.equal(worksheet.search,true);assert.equal(worksheet.columnResize,false);
});
test('OOXML presentation is translated into validated native options using SheetJS raw parts',()=>{
 const n=(localName,attrs={},children=[])=>({localName,children,getAttribute:key=>attrs[key]??null,getAttributeNS:(_,key)=>attrs['r:'+key]??null,getElementsByTagNameNS:()=>[]});
 const parts={
  styles:n('styleSheet',{},[n('fonts',{},[n('font',{},[n('b'),n('name',{val:'Calibri'}),n('color',{rgb:'FF123456'})])]),n('fills',{},[n('fill',{},[n('patternFill',{patternType:'solid'},[n('fgColor',{rgb:'FFEEEEEE'})])])]),n('borders',{},[n('border',{},[n('bottom',{style:'double'},[n('color',{rgb:'FF000000'})])])]),n('cellXfs',{},[n('xf'),n('xf',{fontId:'0',fillId:'0',borderId:'0'},[n('alignment',{horizontal:'right',wrapText:'1'})])])]),
  workbook:n('workbook',{},[n('sheets',{},[n('sheet',{name:'Income','r:id':'rId7'})])]),
  rels:n('Relationships',{},[n('Relationship',{Id:'rId7',Type:'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet',Target:'worksheets/sheet7.xml'})]),
  sheet:n('worksheet',{},[n('sheetViews',{},[n('sheetView',{},[n('pane',{state:'frozen',xSplit:'1',ySplit:'1'})])]),n('sheetData',{},[n('row',{r:'1',ht:'30'},[n('c',{r:'A1',s:'1'})])])])
 };
 const files=Object.fromEntries(Object.entries({'xl/styles.xml':'styles','xl/workbook.xml':'workbook','xl/_rels/workbook.xml.rels':'rels','xl/worksheets/sheet7.xml':'sheet'}).map(([path,key])=>[path,{content:key}]));
 class Parser{parseFromString(key){return {documentElement:parts[key],getElementsByTagName:()=>[]};}}
 const adapt=vm.runInNewContext(read('public/viewers/spreadsheet/workbook.js')+'\nworkbookOptions',{DOMParser:Parser});
 const fixture=fake({'A1':{t:'n',v:1}});const original=fixture.read;fixture.read=()=>({...original(),files});
 const result=adapt(fixture,new ArrayBuffer(1)),w=result.worksheets[0];
 assert.match(w.style.A1,/font-weight:bold/);assert.match(w.style.A1,/color:#123456/);assert.match(w.style.A1,/border-bottom:3px double #000000/);assert.match(w.style.A1,/white-space:pre-wrap/);
 assert.equal(w.freezeColumns,1);assert.equal(w.rows[0].height,40);assert.equal(result.details[0].freezeRows,1);
});
test('CSV and ODS inspection verifies actual content and rejects unsafe expansion',()=>{
 const source=read('lib/resources/inspection.ts').replace(/^import .*;$/gm,'').replace(/\bexport /g,'');
 const {inspectBytes,crc32}=vm.runInNewContext(stripTypeScriptTypes(source)+'\n({inspectBytes,crc32})',{TextDecoder,inflateRawSync,inflateSync});
 const utf=value=>Buffer.from(value,'utf8');
 assert.equal(inspectBytes(utf('ID,Amount\n001,42'),'csv').unsupported,true);
 assert.throws(()=>inspectBytes(utf('<html>no</html>'),'csv'),/plain UTF-8/);
 assert.throws(()=>inspectBytes(Buffer.from([0xff,0xfe,0,1]),'csv'));
 const zip=entries=>{
  const local=[],central=[];let offset=0;
  for(const [name,value] of entries){
   const key=utf(name),data=utf(value),crc=crc32(data),l=Buffer.alloc(30),c=Buffer.alloc(46);
   l.writeUInt32LE(0x04034b50);l.writeUInt32LE(crc,14);l.writeUInt32LE(data.length,18);l.writeUInt32LE(data.length,22);l.writeUInt16LE(key.length,26);
   c.writeUInt32LE(0x02014b50);c.writeUInt32LE(crc,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(key.length,28);c.writeUInt32LE(offset,42);
   local.push(l,key,data);central.push(c,key);offset+=l.length+key.length+data.length;
  }
  const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(central.reduce((n,b)=>n+b.length,0),12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,...central,end]);
 };
 const mime='application/vnd.oasis.opendocument.spreadsheet',xml='<office:spreadsheet><table:table-row><table:table-cell/></table:table-row></office:spreadsheet>';
 assert.equal(inspectBytes(zip([['mimetype',mime],['content.xml',xml]]),'ods').unsupported,true);
 assert.throws(()=>inspectBytes(zip([['mimetype','text/plain'],['content.xml',xml]]),'ods'),/declared Office format/);
 assert.throws(()=>inspectBytes(zip([['mimetype',mime],['content.xml',xml],['Basic/macro.xml','x']]),'ods'),/unsafe/);
 const huge='<office:spreadsheet><table:table-row table:number-rows-repeated="1000"><table:table-cell table:number-columns-repeated="1000"/></table:table-row></office:spreadsheet>';
 assert.throws(()=>inspectBytes(zip([['mimetype',mime],['content.xml',huge]]),'ods'),/cell budget/);
});

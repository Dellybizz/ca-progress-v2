import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {inflateRawSync,inflateSync} from 'node:zlib';
import {inspectXls} from '../lib/resources/xls-inspection.ts';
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
 assert.equal(isSpreadsheetMime('text/csv'),true);assert.equal(isSpreadsheetMime('application/vnd.oasis.opendocument.spreadsheet'),true);assert.equal(isSpreadsheetMime('application/vnd.ms-excel'),true);assert.equal(isSpreadsheetMime('application/octet-stream'),false);
 const access=read('app/api/resources/[id]/access/route.ts');
 assert.match(access,/spreadsheet&&\(!inspected.*?!revision.*?size>10\*1024\*1024/);
 assert.ok(access.indexOf('!isFileOwner(row.owner_user_id,identity.id)')<access.indexOf('const spreadsheet='));
 const viewer=read('components/viewers/universal-spreadsheet-viewer.tsx');
 assert.match(viewer,/sandbox=\{canManage===true\?'allow-scripts allow-modals':'allow-scripts'\}/);assert.match(viewer,/event.origin!=='null'/);assert.match(viewer,/canManage===true&&ownerActions/);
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
 const worksheet=result.worksheets[0];assert.equal(worksheet.data[0][0],'₹450');assert.equal(result.details[0].formulas.A1,'=SUM(B1:B2)');assert.equal(worksheet.rows[0].height,32);assert.match(worksheet.style.A1,/background-color:#FFAA00/);assert.equal(worksheet.style.B1,undefined);assert.equal(worksheet.search,false);assert.equal(worksheet.columnResize,false);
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
 assert.equal(w.freezeColumns,1);assert.equal(w.rows[0].height,40);assert.equal(result.details[0].freezeRows,1);assert.equal(result.details[0].canFreeze,true);assert.equal(w.lazyLoading,false);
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
 const blankTail='<office:spreadsheet><table:table-row><table:table-cell table:style-name="Default" table:number-columns-repeated="16384"/></table:table-row></office:spreadsheet>';
 assert.equal(inspectBytes(zip([['mimetype',mime],['content.xml',blankTail]]),'ods').unsupported,true);
 assert.throws(()=>inspectBytes(zip([['mimetype',mime],['content.xml',blankTail.replace('table:style-name="Default"','office:value="42"')]]),'ods'),/preview budget/);

});

const advanced=vm.runInNewContext(read('public/viewers/spreadsheet/advanced.js')+'\ncaSheetAdvanced');
const objects=vm.runInNewContext(read('public/viewers/spreadsheet/advanced.js')+'\n'+read('public/viewers/spreadsheet/objects.js')+'\ncaSheetObjects',{Uint8Array,DataView,btoa});
test('find searches values and formula strings across visible sheets without changing data',()=>{
 const w=[{data:[['Account','Amount'],['Cash','42']]},{data:[['Cash','10']]}],d=[{formulas:{B2:'=SUM(C1:C3)'}},{formulas:{}}];
 assert.deepEqual(Array.from(advanced.find(w,d,'cash'),h=>[h.s,h.address]),[[0,'A2'],[1,'A1']]);assert.equal(advanced.find(w,d,'sum')[0].address,'B2');assert.equal(advanced.find(w,d,'cash',1).length,1);
});
test('temporary multi-filter and numeric sort preserve source rows and header',()=>{
 const data=[['Group','Value'],['Asset','₹2,000'],['Liability','₹100'],['Asset','₹30']],raw=[['Group','Value'],['Asset',2000],['Liability',100],['Asset',30]];
 const order=advanced.selectRows(data,raw,{keep:1,filters:[{column:0,op:'eq',value:'Asset'},{column:1,op:'gte',value:'20'}],sort:{column:1,direction:'asc'}});
 assert.deepEqual([...order],[0,3,1]);const p=advanced.projected({data,style:{B4:'font-weight:bold'},rows:{3:{height:40}},columns:[{},{}]},order);
 assert.equal(p.data[1][1],'₹30');assert.equal(p.style.B2,'font-weight:bold');assert.equal(p.rows[1].height,40);assert.equal(data[1][1],'₹2,000');
 assert.equal(advanced.cachedPivot(data,raw,0,1,'sum')[0].value,2030);
});
test('conditional formatting handles cache literals, priority, duplicates and color scales without evaluating expressions',()=>{
 const result=advanced.conditionalStyles([[10,'A'],[30,'A'],[20,'B']],[{ranges:['A1:A3'],type:'cellIs',operator:'greaterThan',formulas:['20'],style:'font-weight:bold',priority:1},{ranges:['A1:A3'],type:'cellIs',operator:'equal',formulas:['1+9'],style:'color:#f00',priority:2},{ranges:['B1:B3'],type:'duplicateValues',style:'color:#123456',priority:3},{ranges:['A1:A3'],type:'colorScale',colors:['#000000','#ffffff'],thresholds:[{type:'min'},{type:'max'}],priority:4}]);
 assert.match(result.styles.A2,/font-weight:bold/);assert.match(result.styles.A1,/#000000/);assert.match(result.styles.B1,/#123456/);assert.equal(result.styles.B3,undefined);assert.doesNotMatch(result.styles.A1,/#f00/);
 assert.equal(advanced.conditionalStyles([[1,2]],[{ranges:['A1:B1'],type:'duplicateValues',priority:1}],1).limited,true);
});
test('drawing relationships reject external and non-package targets and raster dimensions are bounded',()=>{
 assert.equal(objects.resolvePart('xl/drawings/drawing1.xml','../charts/chart1.xml'),'xl/charts/chart1.xml');assert.equal(objects.resolvePart('xl/drawings/drawing1.xml','https://example.test/pic.png'),'');assert.equal(objects.resolvePart('xl/drawings/drawing1.xml','../../../outside'), '');const png=new Uint8Array(24);png.set([137,80,78,71,13,10,26,10]);new DataView(png.buffer).setUint32(16,100);new DataView(png.buffer).setUint32(20,50);assert.equal(objects.raster(png).width,100);new DataView(png.buffer).setUint32(16,100000);assert.equal(objects.raster(png),null);
});
function compoundXls({macro=false,cycle=false}={}){
 const b=Buffer.alloc(512*11);b.set([208,207,17,224,161,177,26,225]);b.writeUInt16LE(3,26);b.writeUInt16LE(0xfffe,28);b.writeUInt16LE(9,30);b.writeUInt16LE(6,32);b.writeUInt32LE(1,44);b.writeUInt32LE(1,48);b.writeUInt32LE(4096,56);b.writeUInt32LE(0xfffffffe,60);b.writeUInt32LE(0xfffffffe,68);for(let p=76;p<512;p+=4)b.writeUInt32LE(0xffffffff,p);b.writeUInt32LE(0,76);
 for(let p=512;p<1024;p+=4)b.writeUInt32LE(0xffffffff,p);b.writeUInt32LE(0xfffffffd,512);b.writeUInt32LE(0xfffffffe,516);for(let i=2;i<=9;i++)b.writeUInt32LE(i===9?0xfffffffe:i+1,512+i*4);if(cycle)b.writeUInt32LE(2,520);
 const entry=(p,name,type,start,size,child=0xffffffff)=>{const n=Buffer.from(name+'\0','utf16le');n.copy(b,p);b.writeUInt16LE(n.length,p+64);b[p+66]=type;b.writeUInt32LE(0xffffffff,p+68);b.writeUInt32LE(0xffffffff,p+72);b.writeUInt32LE(child,p+76);b.writeUInt32LE(start,p+116);b.writeUInt32LE(size,p+120);};
 entry(1024,'Root Entry',5,0xfffffffe,0,1);entry(1152,'Workbook',2,2,4096);
 let p=1536;b.writeUInt16LE(0x0809,p);b.writeUInt16LE(4,p+2);b.writeUInt16LE(0x0600,p+4);b.writeUInt16LE(5,p+6);p+=8;b.writeUInt16LE(0x0085,p);b.writeUInt16LE(8,p+2);b[p+9]=macro?1:0;p+=12;b.writeUInt16LE(0x000a,p);return b;
}
test('legacy XLS inspection accepts ordinary workbook envelopes, rejects macros and cyclic FAT',()=>{
 assert.doesNotThrow(()=>inspectXls(compoundXls()));assert.throws(()=>inspectXls(compoundXls({macro:true})),/macro/);assert.throws(()=>inspectXls(compoundXls({cycle:true})),/repeated/);assert.throws(()=>inspectXls(Buffer.alloc(1536)),/signature/);
});

const batch3=vm.runInNewContext(read('public/viewers/spreadsheet/advanced.js')+'\n'+read('public/viewers/spreadsheet/fidelity.js')+'\n({advanced:caSheetAdvanced,fit:caSheetFidelity})');
test('conditional formulas have bounded safe relative and absolute references, no executable or external expressions',()=>{
 const f=batch3.fit,raw=[[10,20],[30,40]];
 assert.equal(f.evaluate('AND($A1>5,B1<30)',raw,{r:0,c:0},{r:0,c:0}),true);
 assert.equal(f.evaluate('$A1>20',raw,{r:1,c:1},{r:0,c:0}),true);
 assert.equal(f.evaluate('A1*2=20',raw,{r:0,c:0},{r:0,c:0}),true);
 assert.equal(f.evaluate('WEBSERVICE("https://example.test")',raw,{r:0,c:0},{r:0,c:0}),undefined);
 assert.equal(f.evaluate('A1/0',raw,{r:0,c:0},{r:0,c:0}),undefined);
 assert.equal(f.evaluate('[external.xlsx]A1',raw,{r:0,c:0},{r:0,c:0}),undefined);
 assert.equal(f.evaluate('A9>0',raw,{r:0,c:0},{r:0,c:0}),undefined);
});
test('formula conditions, data bars and icon sets are read-only decoration',()=>{
 const raw=[[10],[30],[50]],result=batch3.advanced.conditionalStyles(raw,[
  {ranges:['A1:A3'],type:'expression',formulas:['A1>20'],style:'font-weight:bold',priority:1},
  {ranges:['A1:A3'],type:'dataBar',colors:['#123456'],thresholds:[{type:'min'},{type:'max'}],priority:2},
  {ranges:['A1:A3'],type:'iconSet',iconSet:'3Arrows',thresholds:[{type:'percent',val:'0'},{type:'percent',val:'33'},{type:'percent',val:'67'}],priority:3}
 ]);
 assert.match(result.styles.A2,/font-weight:bold/);assert.doesNotMatch(result.styles.A1,/font-weight/);assert.match(result.styles.A3,/linear-gradient/);assert.equal(result.icons.A1,'↓');assert.equal(result.icons.A3,'↑');assert.equal(raw[2][0],50);
});
test('grouped row and column ranges and defined-name navigation preserve original coordinates',()=>{
 const f=batch3.fit;assert.deepEqual(JSON.parse(JSON.stringify(f.groups([0,1,2,2,1,0]))),[{start:1,end:4,level:1},{start:2,end:3,level:2}]);
 const t=f.target("'Trial Balance'!$B$2:$D$4",['Other','Trial Balance']);assert.equal(t.s,1);assert.equal(t.r,1);assert.equal(t.c,1);assert.equal(t.end.r,3);assert.equal(f.target('[other.xlsx]Sheet!A1',['Sheet']),null);
});
test('selected range statistics and two-axis summaries use numeric cached source values',()=>{
 const f=batch3.fit,raw=[['Dept','Month','Value'],['A','Jan',10],['A','Feb',30],['B','Jan',20]];
 const stat=f.statistics(raw,[0,3,1,2],2,1,2,3);assert.equal(stat.sum,60);assert.equal(stat.average,20);assert.equal(stat.count,3);
 const pivot=f.crossTab(raw,raw,0,1,2,'sum');assert.deepEqual([...pivot.columns],['Jan','Feb']);assert.deepEqual([...pivot.rows[0].values],[10,30]);assert.deepEqual([...pivot.rows[1].values],[20,null]);
});
test('workbook metadata preserves hidden rows and columns, notes, internal links and defined names',()=>{
 const code=read('public/viewers/spreadsheet/advanced.js')+'\n'+read('public/viewers/spreadsheet/fidelity.js')+'\n'+read('public/viewers/spreadsheet/workbook.js')+'\nworkbookOptions';
 const adapt=vm.runInNewContext(code);const fixture=fake({'A1':{v:'Amount',c:[{a:'Teacher',t:'Check'}],l:{Target:'#Income!B2'}},'!rows':[{hidden:true,level:1}],'!cols':[{hidden:true,level:2}]});
 const original=fixture.read;fixture.read=()=>{const result=original();result.Workbook.Names=[{Name:'Total',Ref:'Income!$B$2'}];return result;};
 const result=adapt(fixture,new ArrayBuffer(1));assert.equal(result.details[0].rowMeta[0].hidden,true);assert.equal(result.details[0].colMeta[0].level,2);assert.equal(result.details[0].notes.A1[0].text,'Check');assert.equal(result.details[0].links.A1.target,'#Income!B2');assert.equal(result.names[0].target.c,1);
});
test('drawing anchors use bounded EMU geometry and do not enable external requests; print is owner gated',()=>{
 const node=(localName,textContent='',children=[],attrs={})=>({localName,textContent,children,getAttribute:k=>attrs[k]||''});
 const anchor=node('oneCellAnchor','',[node('from','',[node('row','2'),node('col','1'),node('rowOff','95250'),node('colOff','19050')]),node('ext','',[],{cx:'952500',cy:'476250'})]);const g=objects.anchorGeometry(anchor);assert.equal(g.from.r,2);assert.equal(g.from.dx,2);assert.equal(g.from.dy,10);assert.equal(g.width,100);assert.equal(g.height,50);
 const html=read('public/viewers/spreadsheet/index.html'),viewer=read('public/viewers/spreadsheet/viewer.js');assert.match(html,/worker-src blob:/);assert.match(html,/connect-src 'none'/);assert.match(viewer,/if\(owner\)settings.append\(button\('Print \/ Save as PDF'/);assert.match(viewer,/worker\?\.terminate\(\)/);
});

const batch4=vm.runInNewContext(['advanced','fidelity','objects','charts','print-layout'].map(n=>read('public/viewers/spreadsheet/'+n+'.js')).join('\n')+'\n({objects:caSheetObjects,charts:caSheetCharts,print:caSheetPrint})',{Uint8Array,DataView,btoa});
test('Batch 4 reads only bounded internal cached chart source ranges',()=>{
 const book={SheetNames:['Charts B','Hidden'],Workbook:{Sheets:[{Hidden:0},{Hidden:1}]},Sheets:{'Charts B':{A1:{v:5},A2:{v:8},A3:{v:'bad'}},Hidden:{A1:{v:99}}}};
 assert.deepEqual([...batch4.objects.rangePoints(book,"'Charts B'!$A$1:$A$3",true)],[5,8,null]);
 for(const input of ['[external.xlsx]Hidden!A1','Hidden!A1','SUM(A1:A3)',"'Charts B'!A1:A201"])assert.equal(batch4.objects.rangePoints(book,input,true).length,0);
});
test('drawing geometry extends the grid even when the drawing lies beyond the last data cell',()=>{
 const g={from:{r:11,c:9,dx:0,dy:0},to:{r:27,c:18,dx:0,dy:0},width:0,height:0};
 assert.deepEqual(JSON.parse(JSON.stringify(batch4.objects.drawingBounds([{geometry:g}],9,17))),{rows:28,cols:19,limited:false});
 const far={from:{r:1999,c:119,dx:0,dy:0},width:1600,height:1200};assert.equal(batch4.objects.drawingBounds([{geometry:far}],2,2).limited,true);
});
test('stacked chart positive and negative bars use separate baselines; percentage stack is normalized',()=>{
 const object={type:'bar',grouping:'stacked',series:[{values:[10,-3]},{values:[20,-7]}]};
 const p=batch4.charts.chartLayout(object);assert.equal(p.max,30);assert.equal(p.min,-10);assert.equal(p.segments[1][0].from,10);assert.equal(p.segments[1][1].from,-3);assert.equal(p.segments[1][1].to,-10);
 const norm=batch4.charts.chartLayout({...object,grouping:'percentStacked'});assert.ok(Math.abs(norm.segments[1][0].to-100)<1e-8);assert.equal(norm.min,-100);
});
test('print plan preserves merged source values and spans through hidden rows and columns',()=>{
 const w={mergeCells:{A1:[3,3]}},p=batch4.print.plan(w,{r0:0,r1:3,c0:0,c1:3},new Set([0]),new Set([1]));
 const merged=p.rows[0].cells[0];assert.equal(merged.source.r,0);assert.equal(merged.source.c,0);assert.equal(merged.source.rowSpan,2);assert.equal(merged.source.colSpan,2);assert.equal(p.rows[1].cells.length,1);
});
test('read-only drawings and print are integrated without adding another renderer',()=>{
 const html=read('public/viewers/spreadsheet/index.html'),viewer=read('public/viewers/spreadsheet/viewer.js'),workbook=read('public/viewers/spreadsheet/workbook.js');
 assert.match(html,/charts\.js/);assert.match(html,/print-layout\.js/);assert.match(viewer,/caSheetPrint\.paginate/);assert.match(viewer,/caSheetCharts\.render/);assert.match(workbook,/cells\+bounds\.rows\*bounds\.cols\+baseRemaining<=MAX_CELLS/);assert.match(viewer,/parseFormulas:false,parseHTML:false/);
});

test('native sheet-tab changes synchronize active tools and drawings without requiring a cell click',()=>{
 const source=read('public/viewers/spreadsheet/viewer.js'),start=source.indexOf('function syncActive()'),end=source.indexOf('function observeTabs()',start);
 const tabs=[{classList:{contains:()=>false}},{classList:{contains:k=>k==='jtabs-selected'}},{classList:{contains:k=>k==='jtabs-border'}}];let selected=-1;
 const sync=vm.runInNewContext(source.slice(start,end)+'\nsyncActive',{host:{querySelector:()=>({children:tabs})},model:{worksheets:[{},{}]},active:0,setActive:i=>selected=i});sync();assert.equal(selected,1);assert.match(source,/tabObserver.observe\(headers/);assert.match(source,/function showPanel\(kind\)\{syncActive\(\)/);
});

const batch5=vm.runInNewContext(['advanced','fidelity','objects','metadata'].map(n=>read('public/viewers/spreadsheet/'+n+'.js')).join('\n')+'\ncaSheetMetadata');
test('Batch 5 reads bounded local table relationships, literal validation and cached sparkline data',()=>{
 const n=(localName,attrs={},children=[],textContent='')=>({localName,children,textContent,getAttribute:k=>attrs[k]||'',getAttributeNS:(_namespace,k)=>attrs['r:'+k]||''});
 const spark=n('sparkline',{},[n('f',{},[],"'Inputs'!B2:D2"),n('sqref',{},[],'E2')]);
 const external=n('sparkline',{},[n('f',{},[],'[other.xlsx]Inputs!A1'),n('sqref',{},[],'E3')]);
 const hidden=n('sparkline',{},[n('f',{},[],'Hidden!A1'),n('sqref',{},[],'E4')]);
 const group=n('sparklineGroup',{type:'line',high:'1'},[n('colorSeries',{rgb:'FF176B49'}),n('sparklines',{},[spark,external,hidden])]);
 const sheet=n('worksheet',{},[n('tableParts',{},[n('tablePart',{'r:id':'t'}),n('tablePart',{'r:id':'external'})]),n('dataValidations',{},[n('dataValidation',{sqref:'B2 B4:B8',type:'list',allowBlank:'1'},[n('formula1',{},[],'"Open,Closed"')])])]);sheet.getElementsByTagNameNS=()=>[group];
 const rel=n('Relationships',{},[n('Relationship',{Id:'t',Type:'/table',Target:'../tables/table1.xml'}),n('Relationship',{Id:'external',Type:'/table',TargetMode:'External',Target:'https://example.test/table.xml'})]);
 const table=n('table',{displayName:'Transactions',ref:'A1:D8'},[n('tableColumns',{},[n('tableColumn',{name:'Amount'})]),n('tableStyleInfo',{name:'TableStyleMedium4',showRowStripes:'1'}),n('autoFilter')]);
 const book={SheetNames:['Inputs','Hidden'],Workbook:{Sheets:[{}, {Hidden:1}]},Sheets:{Inputs:{B2:{v:10},C2:{v:20},D2:{v:30}},Hidden:{A1:{v:999}}}};
 const data=batch5.read(book,'xl/worksheets/sheet1.xml',sheet,(_book,path)=>path.endsWith('.rels')?rel:table,'Inputs');
 assert.equal(data.tables.length,1);assert.equal(data.tables[0].name,'Transactions');assert.deepEqual([...data.validations[0].literal],['Open','Closed']);assert.equal(batch5.contains(data.validations[0].ranges[1],7,1),true);
 assert.deepEqual(Object.keys(data.sparklines),['E2']);assert.deepEqual([...data.sparklines.E2.values],[10,20,30]);assert.equal(data.sparklines.E2.color,'#176B49');
 const ext=batch5.extents(data.tables,data.sparklines,2,4);assert.equal(ext.rows,8);assert.equal(ext.cols,5);
 const styles={A1:'background-color:#abcdef'};batch5.tableStyles(data.tables,styles,8,5);assert.equal(styles.A1,'background-color:#abcdef');assert.match(styles.B1,/font-weight:bold/);assert.match(styles.A2,/background-color:/);
});
test('sparkline preview uses numeric values and supports blank gaps and signed columns',()=>{
 const calls=[],ctx={beginPath(){},moveTo(...v){calls.push(v);},lineTo(...v){calls.push(v);},stroke(){},arc(...v){calls.push(v);},fill(){},fillRect(...v){calls.push(v);}};
 const canvas={getContext:()=>ctx};for(const type of ['line','column','stacked'])batch5.draw(canvas,{type,values:[-10,null,0,20],empty:'gap',axis:true,high:true,color:'#176b49',negative:'#b91c1c'});
 assert.ok(calls.length>10);assert.ok(calls.flat().every(Number.isFinite));assert.equal(canvas.width,240);
});
test('viewport compensation gives back physical space at 50, 75, 100 and 200 percent zoom',()=>{
 for(const zoom of [.5,.75,1,2]){const v=batch5.viewport(900,600,zoom);assert.equal(v.width*v.scale,900);assert.equal(v.height*v.scale,600);}
 const viewer=read('public/viewers/spreadsheet/viewer.js'),css=read('public/viewers/spreadsheet/viewer.css');
 assert.match(viewer,/document.body.style.zoom/);assert.match(viewer,/--sheet-height/);assert.match(css,/width:var\(--sheet-width,100%\)/);assert.match(read('public/viewers/spreadsheet/workbook.js'),/cells\+extra.rows\*extra.cols\+baseRemaining<=MAX_CELLS/);
});

test('sparkline data URLs bypass the native style-string parser and native grid width follows zoom',()=>{
 const viewer=read('public/viewers/spreadsheet/viewer.js'),css=read('public/viewers/spreadsheet/viewer.css');assert.match(viewer,/cell\.style\.backgroundImage=/);assert.match(viewer,/applySparkImages\(index\);instances/);assert.doesNotMatch(viewer,/result\.style\[a\].*sparkStyle/);assert.match(css,/#grid\.jss_spreadsheet\{width:var\(--sheet-width,100%\);max-width:var\(--sheet-width,100%\)!important/);
});

test('isolated table filtering and sorting preserve surrounding rows and merged title geometry',()=>{
 const a=batch3.advanced,w={data:[['Title','',''],['Name','Value',''],['A','1',''],['B','2',''],['Total','3',''],['Other','9','']],columns:[{},{},{}],rows:{},style:{},mergeCells:{A1:[3,1]}};
 const scope=a.tableScope(w,{range:{r0:1,r1:4,c0:0,c1:1},header:true,totals:true});
 assert.equal(scope.start,2);assert.equal(scope.end,3);
 const raw=w.data.map(row=>row.map(v=>/^\d+$/.test(v)?Number(v):v));
 const order=a.tableOrder(w.data,raw,scope,[{column:1,op:'gte',value:'2'}],{column:1,direction:'desc'});
 assert.deepEqual([...order],[0,1,3,4,5]);const projected=a.projected(w,order);assert.deepEqual([...projected.mergeCells.A1],[3,1]);assert.equal(projected.data[2][0],'B');assert.equal(projected.data[3][0],'Total');
 assert.equal(a.tableScope({...w,data:w.data.map((r,i)=>i===2?['A','1','unrelated']:r)},{range:{r0:1,r1:4,c0:0,c1:1},header:true,totals:true}),null);
 assert.equal(a.tableScope({...w,mergeCells:{A3:[2,1]}},{range:{r0:1,r1:4,c0:0,c1:1},header:true,totals:true}),null);
});
test('print layout separates controls and full paper preview, with explicit accessible field names',()=>{
 const viewer=read('public/viewers/spreadsheet/viewer.js'),css=read('public/viewers/spreadsheet/viewer.css');assert.match(viewer,/control.setAttribute\('aria-label',label\)/);assert.match(viewer,/settings.append\(field\('Print range'/);assert.match(viewer,/if\(owner\)settings.append\(button\('Print \/ Save as PDF'/);assert.match(css,/#tools\[data-tool=print\] #tool-body\{display:grid/);assert.match(css,/\.sheet-print-preview\[data-orientation=landscape\]/);assert.match(css,/#grid>\.jtabs-headers-container\{order:2/);
});

test('switching workbook source or ownership starts an isolated new viewer session',()=>{
 const source=read('components/viewers/universal-spreadsheet-viewer.tsx');assert.match(source,/SpreadsheetSession key=\{JSON.stringify\(\[props.source,props.mimeType,props.canManage===true\]\)\}/);assert.match(source,/sandbox=\{canManage===true\?'allow-scripts allow-modals':'allow-scripts'\}/);
});

test('summary source range excludes unrelated worksheet sections and counts nonempty values only',()=>{
 const a=batch3.advanced,raw=[['Title','',''],['Region','Product','Amount'],['East','A',100],['East','B',200],['West','A',null],['Unrelated','Example',999]];
 const t=batch3.fit.target('A2:C5',['Sheet']);const source=a.summarySource(raw,raw,t,true,[0,1,2]);assert.equal(source.data.length,3);
 const counts=a.cachedPivot(source.data,source.raw,0,2,'count',0);assert.equal(counts[0].value,2);assert.equal(counts[1].value,0);
 const cross=batch3.fit.crossTab(source.data,source.raw,0,1,2,'sum',0);assert.deepEqual([...cross.rows[0].values],[100,200]);assert.equal(cross.rows.length,2);
 assert.equal(a.summarySource(raw,raw,t,true,[3]),null);
});

test('print paginates both dimensions, honors saved breaks and fits a range on one physical page',()=>{
 const w={columns:Array.from({length:12},()=>({width:100})),rows:Object.fromEntries(Array.from({length:50},(_,r)=>[r,{height:30}])),mergeCells:{}};
 const range={r0:0,r1:49,c0:0,c1:11},p=batch4.print.paginate(w,range,new Set(),new Set(),{paper:9,orientation:'portrait',rowBreaks:[10],colBreaks:[4]});
 assert.equal(p.width,210*96/25.4);assert.equal(p.pages[0].range.r1,9);assert.equal(p.pages[0].range.c1,3);assert.ok(p.pages.length>1);
 const covered=new Set();for(const page of p.pages)for(const row of page.layout.rows)for(const cell of row.cells){const k=row.r+':'+cell.c;assert.equal(covered.has(k),false);covered.add(k);}assert.equal(covered.size,600);
 const fit=batch4.print.paginate(w,range,new Set(),new Set(),{paper:1,orientation:'landscape',fitWidth:1,fitHeight:1});
 assert.equal(fit.width,279.4*96/25.4);assert.equal(fit.pages.length,1);assert.ok(fit.scale<1);
});
test('drawing crossing page boundaries retains the same geometry and clips at the page edge',()=>{
 const w={columns:Array.from({length:10},()=>({width:100})),rows:{},mergeCells:{}},objects=[{kind:'chart',geometry:{from:{r:0,c:2,dx:10,dy:4},to:{r:4,c:7,dx:10,dy:4}}}];
 const p=batch4.print.paginate(w,{r0:0,r1:9,c0:0,c1:9},new Set(),new Set([0]),{colBreaks:[4],objects});
 assert.equal(p.pages.length,2);assert.equal(p.pages[0].drawings[0].x,110);assert.equal(p.pages[1].drawings[0].x,-190);assert.equal(p.pages[1].drawings[0].width,500);
});
test('secondary chart axis scales do not contaminate primary scale or stacks',()=>{
 const object={type:'combo',axes:[{id:'1',min:0,max:1000},{id:'2',min:0,max:1,majorUnit:.25,format:'0%'}],series:[{type:'bar',axisId:'1',values:[400,800]},{type:'line',axisId:'2',values:[.1,.8]}]};
 const p=batch4.charts.chartLayout(object);assert.equal(p.secondary,true);assert.equal(p.max,1000);assert.equal(p.scales[1].max,1);assert.deepEqual([...p.seriesAxes],[0,1]);assert.deepEqual([...batch4.charts.axisTicks(p.scales[1])],[0,.25,.5,.75,1]);assert.equal(batch4.charts.axisFormat(.25,object.axes[1]),'25%');
 const stacked=batch4.charts.chartLayout({...object,series:[{type:'bar',grouping:'stacked',axisId:'1',values:[400]},{type:'bar',grouping:'stacked',axisId:'2',values:[.4]}]});assert.equal(stacked.segments[1][0].from,0);
});
test('print preview bounds page count and omits hidden dimensions',()=>{
 const w={columns:[{width:100}],rows:Object.fromEntries(Array.from({length:120},(_,r)=>[r,{height:400}])),mergeCells:{}};
 const p=batch4.print.paginate(w,{r0:0,r1:119,c0:0,c1:0},new Set(),new Set(),{scale:400});assert.equal(p.limited,true);
 const empty=batch4.print.paginate(w,{r0:0,r1:2,c0:0,c1:0},new Set(),new Set([0]));assert.equal(empty.pages.length,0);
});
test('owner-only workbook diagnostics are local and use measured scroll-to-frame samples',()=>{
 const viewer=read('public/viewers/spreadsheet/viewer.js');
 assert.match(viewer,/if\(owner\)drawPerformance\(\)/);assert.match(viewer,/parseAndAdaptMs:performance\.now\(\)-started/);assert.match(viewer,/await next\(\);await next\(\)/);assert.match(viewer,/content\.scrollLeft=left;content\.scrollTop=top/);
});
test('scatter value scale uses saved vertical axis regardless of XML axis order',()=>{
 const object={type:'scatter',axes:[{id:'y',position:'l',min:-10,max:50},{id:'x',position:'b',min:100,max:200}],series:[{axisId:'y',values:[1,3],xValues:[120,160]}]};
 const p=batch4.charts.chartLayout(object);assert.equal(p.min,-10);assert.equal(p.max,50);assert.equal(p.secondary,false);
});


test('reference-first chart projection delegates standard charts to the pinned native engine',()=>{
 const prep=read('scripts/resources/prepare-spreadsheet-assets.mjs'),viewer=read('public/viewers/spreadsheet/viewer.js'),charts=read('public/viewers/spreadsheet/charts.js');
 assert.match(prep,/name:'chart\.js',version:'4\.5\.0',license:'MIT',integrity:'sha512-/);
 assert.match(viewer,/d\.objects\.some\(o=>o\.kind==='chart'&&o\.type!=='stock'\)\)\)await loadChartEngine/);
 assert.match(viewer,/chartjs-4\.5\.0\.js/);
 assert.match(charts,/new root\.Chart\(scratch,nativeConfig\(o\)\)/);
 assert.match(charts,/finally\{chart\.destroy\(\);\}/);
 assert.match(charts,/renderStock\(canvas,o\)/);
 assert.doesNotMatch(read('public/viewers/spreadsheet/index.html'),/chartjs-4\.5\.0\.js/);
});
test('native datasets preserve charts, secondary axes, signed percentages and bubble coordinates',()=>{
 const base={title:'Actual source data',legend:true,series:[{name:'A',type:'bar',values:[10,-3],categories:['Q1','Q2'],axisId:'1'},{name:'B',type:'line',values:[.5,.25],axisId:'2'}],axes:[{id:'1',position:'l',min:-100,max:100},{id:'2',position:'r',min:0,max:1,format:'0%'}]};
 const combo=batch4.charts.nativeConfig({...base,type:'combo'});
 assert.equal(combo.type,'bar');assert.equal(combo.data.datasets[1].type,'line');assert.equal(combo.data.datasets[1].yAxisID,'y2');assert.equal(combo.options.scales.y2.max,1);assert.equal(combo.options.scales.y2.ticks.callback(.25),'25%');
 assert.equal(combo.options.animation,false);assert.equal(combo.options.responsive,false);assert.equal(combo.options.events.length,0);
 const normalized=batch4.charts.nativeConfig({...base,type:'bar',grouping:'percentStacked',axes:[],series:[base.series[0],{...base.series[0],values:[30,-9]}]});
 assert.deepEqual([...normalized.data.datasets[0].data],[25,-25]);assert.deepEqual([...normalized.data.datasets[1].data],[75,-75]);
 const bubble=batch4.charts.nativeConfig({type:'bubble',title:'Points',series:[{name:'Series',values:[4,null],xValues:[2,3],sizes:[9,12]}],axes:[]});
 assert.equal(bubble.data.datasets[0].data.length,1);assert.equal(bubble.data.datasets[0].data[0].x,2);assert.equal(bubble.data.datasets[0].data[0].y,4);
});
test('empty drawing sheets do not attach a scroll listener or request drawing layout frames',()=>{
 const viewer=read('public/viewers/spreadsheet/viewer.js');
 assert.match(viewer,/if\(objectFrame\|\|!overlay\?\.childElementCount\)return/);
 assert.ok(viewer.indexOf('if(!overlay.childElementCount){overlay=null;return;}')<viewer.indexOf("scrollHost.addEventListener('scroll',scheduleObjects"));
 assert.match(viewer,/cancelAnimationFrame\(objectFrame\)/);
});

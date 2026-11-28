import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const b=await build({stdin:{contents:"export * from './lib/notes/accounting-semantics';export * from './lib/notes/financial-actions';export * from './lib/notes/financial-formats';export * from './lib/notes/ca-formats';export * from './lib/notes/structured-document';export * from './lib/notes/hierarchy-compatibility';",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm'}),a=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const make=(id='profit',variant='Vertical',custom)=>{const f=a.CA_FORMATS.find(f=>f.id===id);return a.buildCAFormat(f,{title:f.name,variant,currency:'₹',periods:['2026'],rows:custom??a.formatRows(f,variant)})[2];};
const write=(t,row,col,value)=>{t=structuredClone(t);const c=t.content.find(r=>r.attrs.caRowId===row).content.find(c=>c.attrs.caColId===col);c.content=[{type:'paragraph',content:value?[{type:'text',text:value}]:[]}];c.attrs.caRaw=null;return t;};
const raw=(t,row,col='period-0')=>t.content.find(r=>r.attrs.caRowId===row).content.find(c=>c.attrs.caColId===col).attrs.caRaw;
const doc=t=>({schemaVersion:1,engine:'tiptap',engineSchemaVersion:1,kind:'document',entryId:'accounting',revisionId:'test',content:{type:'doc',content:[t]},attachmentIds:[],sourceAttribution:null,layout:a.DEFAULT_LAYOUT});
test('manual templates retain entered totals until assisted totals are explicitly enabled',()=>{let t=make();assert.equal(a.financialConfig(t.attrs.caFormat).autoTotals,false);t=write(write(write(t,'row-1','period-0','100.1'),'row-2','period-0','0.2'),'row-3','period-0','999');assert.equal(a.nodeText(t.content[3].content[2]),'999');t=a.setAccountingMode(t,true);assert.equal(raw(t,'row-3'),'100.3');t=a.setAccountingMode(t,false);assert.equal(raw(t,'row-3'),'100.3');assert.ok(!t.content[3].content[2].attrs.caFormula);});
test('before-total lines join its group; after-total lines stay outside it',()=>{let t=make();t=a.insertFinancialRow(t,2,'item','before-total');assert.equal(t.content[3].attrs.caSection,'income');t=a.insertFinancialRow(t,4,'item','after-total');assert.equal(t.content[5].attrs.caSection,undefined);t=write(write(t,'before-total','period-0','10'),'after-total','period-0','900');t=a.setAccountingMode(t,true);assert.equal(raw(t,'row-3'),'10');});
test('P&L nets reference group totals once, with signed items and tax',()=>{let t=make();for(const [row,value]of [['row-1','1000'],['row-2','100'],['row-4','200'],['row-5','20'],['row-11','30']])t=write(t,row,'period-0',value);t.content.find(r=>r.attrs.caRowId==='row-5').attrs.caSign=-1;t=a.setAccountingMode(t,true);assert.equal(raw(t,'total-expenses'),'180');assert.equal(raw(t,'row-10'),'920');assert.equal(raw(t,'row-12'),'890');});
test('scope follows membership through moves, additions and deletions, excluding workings and headings',()=>{let t=make();t=a.insertFinancialRow(t,1,'working','working');t=write(write(t,'working','period-0','900'),'row-1','period-0','10');t=a.setAccountingMode(t,true);assert.equal(raw(t,'row-3'),'10');t=a.moveFinancialRow(t,2,5);t.content=t.content.filter(r=>r.attrs.caRowId!=='row-1');t=a.refreshAccounting(t);assert.equal(raw(t,'row-3'),'0');});
test('new analysis columns get independent formulas; narration and reference columns are excluded',()=>{let t=a.insertAccountingColumn(make(),3,'analysis');t=write(t,'row-1','analysis','0.123456');t=a.setAccountingMode(t,true);assert.equal(raw(t,'row-3','analysis'),'0.123456');assert.ok(!t.content[3].content[0].attrs.caFormula);assert.ok(!t.content[3].content[1].attrs.caFormula);});
test('paired accounts have independent rows, totals and compact reference widths',()=>{const t=make('ledger','T-account');assert.equal(t.type,'account');assert.equal(t.content.length,2);const right=structuredClone(t.content[1]);t.content[0]=a.insertFinancialRow(t.content[0],2,'item','extra');assert.deepEqual(t.content[1],right);assert.equal(t.content[0].content.length,right.content.length+1);const cols=a.columnsOf(t.content[0]),width=i=>t.content[0].content[0].content[i].attrs.colwidth[0];assert.ok(width(cols.findIndex(c=>c.role==='reference'))<width(cols.findIndex(c=>c.role==='particulars')));assert.match(a.renderStructuredNote(doc(t)),/data-ca-account/);assert.deepEqual(a.validateStructuredNote(doc(t)),doc(t));});
test('new journal reserves most width for particulars and less for L.F.',()=>{const t=make('journal','Standard'),c=a.columnsOf(t),w=t.content[0].content.map(c=>c.attrs.colwidth[0]);assert.equal(c[2].role,'reference');assert.ok(w[1]>w[3]*2);assert.ok(w[2]<w[3]/2);});
test('custom labels are never guessed as automatic totals',()=>{const t=make('profit','Vertical',['My total','Other line']);assert.ok(t.content.slice(1).every(r=>!r.attrs.caTotal));assert.equal(a.financialConfig(t.attrs.caFormat).autoTotals,false);});
test('old clients cannot flatten accounting data; malformed metadata and containers are rejected',()=>{const t=make('balance','Horizontal');assert.ok(a.accountingWriteNeedsReload(doc(t),[]));assert.equal(a.accountingWriteNeedsReload(doc(t),[a.ACCOUNTING_EDITOR_CAPABILITY]),false);const broken=structuredClone(t);broken.content.pop();assert.throws(()=>a.validateStructuredNote(doc(broken)));for(const definition of ['{"version":2,"section":"x"}','{"version":1,"section":"x","rows":[]}','{"version":1,"section":"<script>"}'])assert.throws(()=>a.rowCalculation(definition));});
test('supporting schedule reconciles deductions and renders its result',()=>{
 let t=make('working-note','Supporting schedule');
 for(const [row,value] of [['row-1','200000'],['row-2','30000'],['row-3','10000']])t=write(t,row,'period-0',value);
 assert.equal(a.financialConfig(t.attrs.caFormat).autoTotals,false);
 t=a.setAccountingMode(t,true);
 assert.equal(raw(t,'row-4'),'220000');
 assert.deepEqual(a.validateStructuredNote(doc(t)),doc(t));
 assert.match(a.renderStructuredNote(doc(t)),/2,20,000/);
});
test('all accounting catalogue variants round-trip and render',()=>{
 for(const format of a.CA_FORMATS.filter(f=>f.category!=='Charts & trees')){
  for(const variant of format.variants){
   const blocks=a.buildCAFormat(format,{title:format.name,variant,currency:'₹',periods:['2026'],rows:a.formatRows(format,variant)});
   const note=doc(blocks[2]);
   note.content.content=blocks;
   const reopened=JSON.parse(JSON.stringify(note));
   assert.deepEqual(a.validateStructuredNote(reopened),note,format.id+' '+variant);
   assert.ok(a.renderStructuredNote(reopened).includes('<table'),format.id+' '+variant);
  }
 }
});

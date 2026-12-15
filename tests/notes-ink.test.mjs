import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const built=await build({stdin:{contents:"export * from './lib/notes/ink-model';export * from './lib/notes/page-ink-gesture';export * from './lib/notes/structured-document';export * from './lib/notes/benchmark';",resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'node',format:'esm'});const api=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const stroke=(tool='pen')=>({id:'stroke-1',tool,color:'#2563eb',width:3,points:[[20,30,.2],[60,80,.8]]});
const doc=data=>({schemaVersion:1,engine:'tiptap',engineSchemaVersion:1,kind:'document',entryId:'test',revisionId:'test',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Typed explanation'}]},{type:'ink',attrs:{blockId:'block-ink',label:'Working <1>',width:75,data:JSON.stringify(data)}}]},attachmentIds:[],sourceAttribution:null,layout:{...api.DEFAULT_LAYOUT}});
test('ink remains structured and editable across server roundtrip and safe reader export',()=>{const data={version:1,strokes:['pen','highlighter','line','rectangle','ellipse'].map((t,i)=>({...stroke(t),id:'stroke-'+i}))};const value=doc(data);assert.deepEqual(api.readStructuredNote(JSON.stringify(value)),value);const html=api.renderStructuredNote(value);assert.match(html,/Working &lt;1&gt;/);assert.match(html,/width:75%/);assert.match(html,/<svg/);assert.match(html,/<ellipse/);assert.match(html,/opacity="0.28"/);assert.equal((html.match(/data-ink-id/g)||[]).length,5);assert.doesNotMatch(html,/data:image|<script/);});
test('untrusted ink cannot inject SVG, colors, attributes or nonfinite geometry',()=>{for(const patch of [{tool:'script'},{color:'url(javascript:bad)'},{width:0},{width:Infinity},{id:'x" onclick="bad'},{points:[[NaN,2,.5]]},{points:[[1001,2,.5]]},{points:[[2,-1,.5]]},{points:[[2,1,2]]},{points:[[2,1,.5,7]]},{html:'<script>'},{tool:'ellipse',points:[[1,2,.5]]}])assert.throws(()=>api.validateInk({version:1,strokes:[{...stroke(),...patch}]}));for(const data of [{version:2,strokes:[]},{version:1,strokes:[stroke(),stroke()]},{version:1,strokes:[],svg:'bad'},{version:1,strokes:Array.from({length:4001},(_,i)=>({...stroke(),id:'x'+i}))}])assert.throws(()=>api.validateInk(data));const invalid=doc({version:1,strokes:[]});invalid.content.content[1].attrs.data='<svg onload="bad">';assert.throws(()=>api.validateStructuredNote(invalid));});
test('ink limits bound storage and generated SVG while retaining pressure samples',()=>{const data={version:1,strokes:[{...stroke(),points:Array.from({length:4000},(_,i)=>[i%1000,i%600,(i%10)/10])}]};api.validateInk(data);assert.ok(api.renderStructuredNote(doc(data)).length<200000);data.strokes.push(...Array.from({length:25},(_,i)=>({...stroke(),id:'overflow-'+i,points:data.strokes[0].points})));assert.throws(()=>api.validateInk(data));assert.match(api.renderInk({version:1,strokes:[stroke()]}),/<path fill="#2563eb" d="M[^"]+Z"/);});
test('lasso geometry, stroke erasing and bounded selection transforms preserve other ink',()=>{const a=stroke(),b={...stroke(),id:'other',points:[[900,500,.5],[950,550,.5]]};assert.equal(api.inkInside([20,30,.5],[[0,0,.5],[100,0,.5],[100,100,.5],[0,100,.5]]),true);assert.equal(api.inkHit(a,[40,55,.5]),true);assert.equal(api.inkHit(a,[800,500,.5]),false);const moved=api.transformInk([a,b],new Set([a.id]),-100,1000,2);assert.deepEqual(moved[1],b);api.validateInk({version:1,strokes:moved});assert.deepEqual(moved[0].points.map(p=>p[2]),a.points.map(p=>p[2]));assert.equal(api.inkBounds([moved[0]]).bottom,600);assert.equal(api.inkHit({...a,tool:'rectangle'},[40,30,.5]),true);assert.equal(api.inkHit({...a,tool:'ellipse'},[40,30,.5]),true);});

test('page ink preserves its sheet anchor and fills the paper in the exported markup',()=>{
 const value=doc({version:1,strokes:[stroke()]});
 const attrs=value.content.content[1].attrs;
 Object.assign(attrs,{pageInk:true,caPosition:JSON.stringify({version:2,page:2,x:0,y:0}),width:100});
 assert.deepEqual(api.readStructuredNote(JSON.stringify(value)),value);
 assert.match(api.renderStructuredNote(value),/data-note-page-ink="true".*preserveAspectRatio="none"/);
 delete attrs.caPosition;
 assert.throws(()=>api.validateStructuredNote(value));
});

test('cross-page strokes are clipped independently at each paper edge',()=>{
 const start={x:80,y:30,pressure:.2},end={x:130,y:50,pressure:.7};
 const left=api.clipPaperSegment(start,end,{left:0,right:100,top:0,bottom:150});
 const right=api.clipPaperSegment(start,end,{left:110,right:210,top:0,bottom:150});
 assert.deepEqual(left.map(p=>[p.x,p.y]),[[80,30],[100,38]]);
 assert.deepEqual(right.map(p=>[p.x,p.y]),[[110,42],[130,50]]);
 assert.ok(Math.abs(right[0].pressure-.5)<.001);
 assert.equal(api.clipPaperSegment(start,end,{left:0,right:100,top:160,bottom:310}),null);
});

test('eraser sweeps between sparse samples and lasso selects crossing strokes',()=>{
 const line={...stroke('line'),points:[[10,40,.5],[90,40,.5]]};
 assert.equal(api.inkHit(line,[50,70,.5],2,[50,10,.5]),true);
 assert.equal(api.inkHit(line,[50,70,.5],2,[50,60,.5]),false);
 assert.equal(api.inkIntersectsLasso(line,[[35,30,.5],[65,30,.5],[65,50,.5],[35,50,.5]]),true);
});

test('ink groups survive reopening, duplicate independently and align as a unit',()=>{
 const a=stroke(),b={...stroke(),id:'b',points:[[120,40,.5],[160,90,.5]],groupId:'group-1'};
 const c={...stroke(),id:'c',points:[[180,80,.5],[210,110,.5]],groupId:'group-1'};
 const strokes=[a,b,c];
 const value=doc({version:1,strokes});
 assert.deepEqual(api.readStructuredNote(JSON.stringify(value)),value);
 assert.deepEqual([...api.expandInkSelection(strokes,new Set(['b']))],['b','c']);
 let id=0;
 const copies=api.duplicateInk(strokes,new Set(['b','c']),()=>`copy-${++id}`);
 assert.equal(copies[0].groupId,copies[1].groupId);
 assert.notEqual(copies[0].groupId,b.groupId);
 assert.equal(copies[0].points[0][0],b.points[0][0]+12);
 const aligned=api.alignInk(strokes,new Set(['stroke-1','b','c']),'left');
 assert.equal(aligned[1].points[0][0],a.points[0][0]);
 assert.equal(aligned[2].points[0][0]-aligned[1].points[0][0],c.points[0][0]-b.points[0][0]);
 assert.throws(()=>api.validateInk({version:1,strokes:[{...a,groupId:'bad group'}]}));
});

test('bound arrows follow shape edges and detach safely after deletion',()=>{
 const a={...stroke('rectangle'),points:[[20,20,.5],[40,40,.5]]};
 const b={...stroke('ellipse'),id:'shape-b',points:[[100,20,.5],[140,40,.5]]};
 const arrow={...stroke('arrow'),id:'arrow',binding:[a.id,b.id]};
 const attached=api.withBoundInkArrows([a,b,arrow]);
 assert.deepEqual(attached[2].points,[[40,30,.5],[100,30,.5]]);
 const moved=api.withBoundInkArrows(api.transformInk(attached,new Set([b.id]),20,0));
 assert.deepEqual(moved[2].points[1],[120,30,.5]);
 assert.match(api.renderInk({version:1,strokes:moved}),/data-ink-id="arrow"/);
 const detached=api.withBoundInkArrows(moved.filter(shape=>shape.id!==b.id));
 assert.equal(detached[1].binding,undefined);
 api.validateInk({version:1,strokes:detached});
 assert.throws(()=>api.validateInk({version:1,strokes:[a,arrow]}));
});

test('brush settings round-trip and change the outline while legacy pen strokes still render',()=>{
 const original=stroke();
 const pencil={...original,brush:api.INK_BRUSHES.pencil.options};
 const brushPen={...original,brush:api.INK_BRUSHES['brush-pen'].options};
 const value=doc({version:1,strokes:[pencil]});
 assert.deepEqual(api.readStructuredNote(JSON.stringify(value)),value);
 assert.notEqual(api.renderInkStroke(pencil),api.renderInkStroke(brushPen));
 assert.match(api.renderInkStroke(original),/<path/);
 assert.throws(()=>api.validateInk({version:1,strokes:[{...pencil,brush:{...pencil.brush,taper:33}}]}));
});

test('partial eraser splits a sparse pressure-sensitive stroke without removing the ends',()=>{
 const pen={...stroke(),groupId:'group',brush:api.INK_BRUSHES.pencil.options,points:[[20,40,.2],[120,40,.8]]};
 const fragments=api.eraseInkSegment(pen,[70,10,.5],[70,70,.5],5,()=>'fragment');
 assert.equal(fragments.length,2);
 assert.deepEqual(fragments[0].points[0],pen.points[0]);
 assert.deepEqual(fragments[1].points.at(-1),pen.points.at(-1));
 assert.ok(fragments[0].points.at(-1)[0]<64&&fragments[1].points[0][0]>76);
 assert.deepEqual(fragments.map(fragment=>fragment.groupId),['group','group']);
 assert.deepEqual(fragments[1].brush,pen.brush);
 api.validateInk({version:1,strokes:fragments});
 assert.equal(api.eraseInkSegment(pen,[0,0,.5],[5,5,.5],5,()=>'unused')[0],pen);
});

test('graphite, technical and angled chisel nibs retain distinct export geometry',()=>{
 const pen=stroke();
 const graphite={...pen,brush:api.INK_BRUSHES.pencil.options};
 const technical={...pen,brush:api.INK_BRUSHES.technical.options};
 const chisel={...pen,brush:{...api.INK_BRUSHES.chisel.options,angle:80,opacity:.6}};
 assert.match(api.renderInkStroke(graphite),/stroke-dasharray/);
 assert.match(api.renderInkStroke(technical),/<polyline/);
 assert.match(api.renderInkStroke(chisel),/opacity="0.6".*<path/);
 assert.notEqual(api.renderInkStroke(chisel),api.renderInkStroke({...chisel,brush:{...chisel.brush,angle:10}}));
 assert.deepEqual(api.readStructuredNote(JSON.stringify(doc({version:1,strokes:[chisel]}))),doc({version:1,strokes:[chisel]}));
 assert.throws(()=>api.validateInk({version:1,strokes:[{...chisel,brush:{...chisel.brush,angle:181}}]}));
});

test('partial erasing masks the original tapered outline and moves the mask with the stroke',()=>{
 const pen={...stroke(),brush:api.INK_BRUSHES['brush-pen'].options};
 const original=api.renderInkStroke(pen);
 const [erased]=api.maskInkSegment(pen,[40,40,.5],[40,70,.5],5);
 assert.deepEqual(erased.points,pen.points);
 const output=api.renderInkStroke(erased);
 assert.match(output,/<mask/);
 assert.ok(output.includes(original.slice(original.indexOf('<path'),original.indexOf('</g>'))));
 api.validateInk({version:1,strokes:[erased]});
 const [moved]=api.transformInk([erased],new Set([erased.id]),10,20);
 assert.deepEqual(moved.cuts[0],[50,60,50,90,5]);
});

test('partial eraser reaches a visible pressure-expanded edge beyond the raw stroke width',()=>{
 const pen={...stroke(),width:20,brush:api.INK_BRUSHES['brush-pen'].options,points:[[100,100,1],[150,100,1],[200,100,1],[250,100,1]]};
 const path=api.renderInkStroke(pen);
 const edge=[...path.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(match=>[Number(match[1]),Number(match[2]),.5]).find(([x,y])=>x>110&&x<240&&Math.abs(y-100)>11);
 assert.ok(edge,'pressure produces visible ink beyond the nominal width');
 const [first]=api.maskInkSegment(pen,[165,90,.5],[165,110,.5],5);
 const [second]=api.maskInkSegment(first,edge,edge,1);
 assert.equal(second.cuts.length,2);
 assert.deepEqual(second.points,pen.points);
});

test('partial erase covers the mask fringe and coalesces fully covered cuts',()=>{
 const initial=stroke();
 const point=[40,55,.5];
 const [first]=api.maskInkSegment(initial,point,point,3,.75);
 assert.equal(first.cuts[0][4],3.75);
 assert.equal(api.maskInkSegment(first,point,point,3,.75)[0],first);
 const [wider]=api.maskInkSegment(first,[20,30,.5],[60,80,.5],6,.75);
 assert.equal(wider.cuts.length,1);
 assert.equal(wider.cuts[0][4],6.75);
 assert.deepEqual(wider.points,initial.points);
});

test('dense ink fits the expanded structured limit and masked exports are stable on retry',()=>{
 const strokes=Array.from({length:8},(_,i)=>({...stroke(),id:'dense-'+i,
  brush:api.INK_BRUSHES.chisel.options,
  points:Array.from({length:650},(_,j)=>[(j*.97)%1000,(j*13+i)%600,.7]),
  cuts:[[80,100,120,120,8]]
 }));
 const value=doc({version:1,strokes});
 const html=api.renderStructuredNote(value);
 assert.ok(html.length>200000&&html.length<600000);
 assert.equal(api.renderStructuredNote(value),html);
 assert.equal(api.readStructuredNote(JSON.stringify(value)).content.content[1].attrs.data,value.content.content[1].attrs.data);
});

test('a 200-page mixed note keeps page anchors, linked text, images and tables through validation',()=>{
 const value=doc({version:1,strokes:[]});
 const attachment='22222222-2222-4222-8222-222222222222';
 value.attachmentIds=[attachment];
 value.content.content=[];
 for(let page=1;page<=200;page++){
  if(page>1)value.content.content.push({type:'pageBreak'});
  value.content.content.push({type:'paragraph',content:[{type:'text',text:'Page '+page,marks:[{type:'link',attrs:{href:'https://example.com/'}}]},
   ...(page%20===0?[{type:'image',attrs:{src:'/api/resources/'+attachment+'/access',alt:'Working example'}}]:[])]});
  if(page%8===0)value.content.content.push({type:'table',content:[{type:'tableRow',content:[{type:'tableCell',content:[{type:'paragraph',content:[{type:'text',text:'Working '+page}]}]}]}]});
  value.content.content.push({type:'ink',attrs:{label:'Handwriting',width:100,pageInk:true,
   caPosition:JSON.stringify({version:2,page,x:0,y:0}),data:JSON.stringify({version:1,strokes:[stroke()]})}});
 }
 assert.deepEqual(api.validateStructuredNote(value,[attachment]),value);
 assert.deepEqual(api.readStructuredNote(JSON.stringify(value)),value);
 const html=api.renderStructuredNote(value);
 assert.equal((html.match(/data-note-page-ink="true"/g)||[]).length,200);
 assert.match(html,/Working 200/);
});

test('benchmark separates the UTF-8 cost of brush ink and a page break',()=>{
 const points=Array.from({length:1000},(_,i)=>[20+i*.8,30+i*.4,.5]);
 const ink={...stroke(),brush:api.INK_BRUSHES['brush-pen'].options,points};
 const empty=doc({version:1,strokes:[]});
 const drawn=doc({version:1,strokes:[ink]});
 const before=api.measureNote(empty),after=api.measureNote(drawn);
 assert.equal(after.points,1000);
 assert.ok(after.inkJson>before.inkJson);
 assert.ok(after.inkHtml>before.inkHtml);
 assert.ok(after.inkHtml<3000,'a smooth dense stroke needs a compact outline');
 assert.equal(after.structured,Buffer.byteLength(JSON.stringify(drawn)));
 drawn.content.content.push({type:'pageBreak'},{type:'paragraph'});
 const next=api.measureNote(drawn);
 assert.equal(next.pageBreaks,1);
 assert.equal(next.inkHtml,after.inkHtml);
 assert.ok(next.html>after.html);
});

test('existing eraser cuts share SVG paths without losing radii, dots or separated subpaths',()=>{
 const ink={...stroke(),cuts:[[20,30,20,30,3],[30,40,38,42,3],[38,42,49,44,3],[45,40,45,40,5]]};
 const html=api.renderInkStroke(ink);
 assert.match(html,/d="M20 30L20 30M30 40L38 42L49 44"[^>]*stroke-width="6"/);
 assert.match(html,/d="M45 40L45 40"[^>]*stroke-width="10"/);
 assert.equal((html.match(/stroke="black"/g)||[]).length,2);
});

test('a dense eraser sweep keeps the bends and records few cuts without altering editable ink',()=>{
 const pen={...stroke(),points:[[20,30,.2],[40,55,.5],[60,80,.8]]};
 const samples=Array.from({length:450},(_,i)=>{
  const t=i/449;
  return [35+t*9,31+t*52+Math.sin(i)*.02,.5];
 });
 const [erased]=api.maskInkSweep([pen],samples,5,.75);
 assert.equal(erased.cuts.length,1);
 assert.deepEqual(erased.points,pen.points);
 assert.deepEqual(api.maskInkSweep([pen],[samples[220]],5,.75)[0].cuts[0].slice(0,4),
  [samples[220][0],samples[220][1],samples[220][0],samples[220][1]].map(v=>Math.round(v*100)/100));
 const [bent]=api.maskInkSweep([pen],[[35,31,.5],[44,55,.5],[42,82,.5]],5);
 assert.ok(bent.cuts.length>1);
});

test('dense erasing crosses the former page and per-stroke limits without losing any strokes',()=>{
 const cuts=Array.from({length:720},(_,i)=>[i%600,i%500,(i%600)+1,i%500,5]);
 const data={version:1,strokes:Array.from({length:100},(_,i)=>({...stroke(),id:'dense-'+i,cuts}))};
 assert.ok(JSON.stringify(data).length>320_000);
 const packed=api.serializeInk(data);
 assert.ok(packed.length<350_000);
 assert.deepEqual(api.parseInk(packed),data);
 assert.equal((api.renderInk(data).match(/<mask /g)||[]).length,1);
 const saved=doc({version:1,strokes:[]});
 saved.content.content[1].attrs.data=packed;
 assert.deepEqual(api.readStructuredNote(JSON.stringify(saved)),saved);
 const later={...data,strokes:[...data.strokes,{...stroke(),id:'later'}]};
 assert.deepEqual(api.parseInk(api.serializeInk(later)),later);
 const tampered=JSON.parse(packed);
 tampered.strokes[0].cuts=[tampered.cuts.length];
 assert.throws(()=>api.parseInk(JSON.stringify(tampered)));
});

test('the partial eraser remains active past 600 cuts on one stroke',()=>{
 const base={...stroke(),tool:'highlighter',points:[[0,300,.5],[1000,300,.5]],
  cuts:Array.from({length:600},(_,i)=>[i,301,i,301,1])};
 const [next]=api.maskInkSegment(base,[900,300,.5],[901,300,.5],2);
 assert.equal(next.cuts.length,601);
 assert.deepEqual(api.parseInk(api.serializeInk({version:1,strokes:[next]})).strokes,[next]);
});

test('identical eraser cut lists share storage and keep exact pressure and cut geometry',()=>{
 const cuts=Array.from({length:180},(_,i)=>[i+.2,300,i+1,301,5]);
 const data={version:1,strokes:Array.from({length:40},(_,i)=>({...stroke(),id:'overlap-'+i,cuts}))};
 const packed=api.serializeInk(data);
 const model=JSON.parse(packed);
 assert.equal(model.cutSets.length,1);
 assert.ok(packed.length<JSON.stringify(data).length/10);
 assert.deepEqual(api.parseInk(packed),data);
 // The previous indexed representation remains readable.
 const legacy={version:2,cuts,strokes:[{...stroke(),cuts:[0,2]}]};
 assert.deepEqual(api.parseInk(JSON.stringify(legacy)).strokes[0].cuts,[cuts[0],cuts[2]]);
});

test('cached hit geometry remains correct when a stroke is moved or widened',()=>{
 const highlighter={...stroke('highlighter'),points:[[10,20,.5],[40,20,.5]]};
 assert.equal(api.inkHit(highlighter,[30,29,.5],1),false);
 assert.equal(api.inkHit({...highlighter,width:24},[30,29,.5],1),true);
 const [moved]=api.transformInk([highlighter],new Set([highlighter.id]),0,100);
 assert.equal(api.inkHit(moved,[30,20,.5],1),false);
 assert.equal(api.inkHit(moved,[30,120,.5],1),true);
});

test('circular erasing on stretched paper masks only the swept footprint, including on shapes',()=>{
 const line={...stroke('line'),points:[[0,50,.5],[100,50,.5]]};
 const [erased]=api.maskInkSegment(line,[50,50,.5],[50,50,.5],6,0,1.5);
 assert.deepEqual(erased.points,line.points);
 assert.deepEqual(erased.cuts,[[50,50,50,50,6,1.5]]);
 const data={version:1,strokes:[erased]};
 assert.deepEqual(api.parseInk(api.serializeInk(data)),data);
 const html=api.renderInk(data);
 assert.match(html,/<mask /);
 assert.match(html,/transform="scale\(1 1.5\)"[^>]*stroke-width="12"/);
});

test('overlapping strokes share one exact eraser mask through repeated sweeps and reload',()=>{
 const strokes=Array.from({length:120},(_,i)=>({...stroke('line'),id:'parallel-'+i,points:[[0,50,.5],[900,50,.5]]}));
 let shared=strokes,individual=strokes;
 for(let i=0;i<30;i++){
  const p=[20+i*15,50,.5];
  shared=shared.map(api.prepareInkEraser(p,p,3,0,1.5));
  individual=individual.map(line=>api.maskInkSegment(line,p,p,3,0,1.5)[0]);
 }
 assert.deepEqual(shared,individual);
 assert.ok(shared.every(line=>line.cuts===shared[0].cuts));
 const restored=api.parseInk(api.serializeInk({version:1,strokes:shared}));
 assert.deepEqual(restored.strokes,shared);
 assert.ok(restored.strokes.every(line=>line.cuts===restored.strokes[0].cuts));
});

test('spatial eraser checks local strokes and gives the same cuts as a full scan',()=>{
 const strokes=Array.from({length:600},(_,i)=>{
  const x=(i%30)*33,y=Math.floor(i/30)*30;
  const tool=['pen','highlighter','line','arrow','rectangle','ellipse'][i%6];
  return {...stroke(tool),id:'grid-'+i,points:[[x,y,.12],[x+20,y+14,.9]]};
 });
 const index=api.indexInkForEraser(strokes);
 let full=strokes,local=strokes.slice(),checked=0;
 for(let i=0;i<90;i++){
  const from=[80+i*8,180+(i%4),.5],to=[96+i*8,185,.5];
  const erase=api.prepareInkEraser(from,to,7,0,1.6);
  full=full.map(erase);
  const candidates=index(from,to,11.2);
  checked+=candidates.size;
  for(const n of candidates)local[n]=erase(local[n]);
 }
 assert.deepEqual(local,full);
 assert.ok(checked<600*90/10);
});

test('fully covered ink leaves the render model while partially visible ink stays',()=>{
 const line={...stroke('line'),points:[[10,50,.5],[90,50,.5]]};
 const part=api.maskInkSegment(line,[10,50,.5],[49,50,.5],8)[0];
 assert.equal(api.fullyErasedInk(part),false);
 const covered=api.maskInkSegment(part,[53,50,.5],[90,50,.5],8)[0];
 assert.equal(api.fullyErasedInk(covered),true);
 const gap=api.maskInkSegment(part,[75,50,.5],[90,50,.5],8)[0];
 assert.equal(api.fullyErasedInk(gap),false);
 assert.equal(api.fullyErasedInk(line),false);
});

test('live masks skip historical cuts outside the painted area and keep intersecting cuts',()=>{
 const cuts=[[20,20,25,20,3],[900,500,950,500,4],[30,0,30,10,6,2]];
 const bounds={x:10,y:20,right:40,bottom:30};
 const mask=api.renderInkMask(cuts,'fixture',bounds);
 assert.match(mask,/width="30" height="10"/);
 assert.match(mask,/M20 20L25 20/);
 assert.match(mask,/transform="scale\(1 2\)"/);
 assert.doesNotMatch(mask,/900 500/);
 assert.match(api.renderInkMask(cuts,'exported'),/900 500/);
});

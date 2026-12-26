// Sandboxed, read-only CA Progress workbook surface. Native CE grid remains the only worksheet renderer.
let opened=false,owner=false,model=null,instances=[],active=0,busy=false,panel='',queryHits=[],hitIndex=-1,selectedColumn=0;
let orders=[],views=[],filters=[],sorting=[],tableSelections=[],hiddenRows=[],hiddenCols=[],appliedRows=[],appliedCols=[],selected=null,renderVersion=0,observer=null,tabObserver=null,overlay=null,objectFrame=0,scrollHost=null;
const parentOrigin=new URL(document.referrer).origin;
const send=(type,extra={})=>parent.postMessage({type,...extra},parentOrigin);
const id=name=>document.getElementById(name),adv=window.caSheetAdvanced,fit=window.caSheetFidelity;
const make=(tag,label,cls)=>{const node=document.createElement(tag);if(label!==undefined)node.textContent=label;if(cls)node.className=cls;return node;};
const meta=window.caSheetMetadata;let sheetZoom=1;const timing={};const sparkImages=new WeakMap();
function resizeSurface(){const size=meta.viewport(window.innerWidth,window.innerHeight,sheetZoom);document.documentElement.style.setProperty('--sheet-width',size.width+'px');document.documentElement.style.setProperty('--sheet-height',size.height+'px');document.body.style.zoom=String(size.scale);freezeRows(instances[active],active);scheduleObjects();}
window.addEventListener('resize',resizeSurface);
const host=id('grid'),body=id('tool-body'),heading=id('tool-heading'),panelHost=id('tools');
function button(label,action){const b=make('button',label);b.type='button';b.addEventListener('click',action);return b;}
function field(label,control){const row=make('label',undefined,'sheet-field');control.setAttribute('aria-label',label);row.append(make('span',label),control);return row;}
function select(options,selected){const s=make('select');for(const [value,label]of options){const o=make('option',label);o.value=value;s.append(o);}if(selected!==undefined)s.value=selected;return s;}
function cols(sheet){return model.worksheets[sheet].columns.map((_,c)=>[String(c),adv.address(0,c).replace(/1$/,'')]);}
function sourceRow(sheet,row){return orders[sheet]?.[row]??-1;}
function clearSelection(){selected=null;id('formula-address').textContent='—';id('formula-value').textContent='';id('formula-value').removeAttribute('title');id('selection-stats').textContent='';}
function visibility(index){
 const instance=instances[index];if(!instance)return;const rh=[],rs=[],ch=[],cs=[],nextRows=new Set(),nextCols=new Set(),oldRows=appliedRows[index]||new Set(),oldCols=appliedCols[index]||new Set();
 orders[index].forEach((r,i)=>{if(hiddenRows[index].has(r)){nextRows.add(i);if(!oldRows.has(i))rh.push(i);}else if(oldRows.has(i))rs.push(i);});
 model.worksheets[index].columns.forEach((_,i)=>{if(hiddenCols[index].has(i)){nextCols.add(i);if(!oldCols.has(i))ch.push(i);}else if(oldCols.has(i))cs.push(i);});
 if(rs.length)instance.showRow(rs);if(rh.length)instance.hideRow(rh);if(cs.length)instance.showColumn(cs);if(ch.length)instance.hideColumn(ch);appliedRows[index]=nextRows;appliedCols[index]=nextCols;scheduleObjects();
}
function scheduleObjects(){if(objectFrame||!overlay?.childElementCount)return;objectFrame=requestAnimationFrame(()=>{objectFrame=0;positionObjects();});}
function positionObjects(){
 const instance=instances[active],content=instance?.content;if(!content?.isConnected||!overlay||scrollHost!==content)return;
 const bounds=content.getBoundingClientRect(),zoom=content.offsetWidth?bounds.width/content.offsetWidth:1;
 if(!zoom||!Number.isFinite(zoom))return;
 for(const item of overlay.children){const o=model.details[active].objects[Number(item.dataset.index)],g=o.geometry,start=g?.from,row=start&&(views[active]?orders[active].indexOf(start.r):start.r);
  if(!start||row<0||views[active]||hiddenRows[active].has(start.r)||hiddenCols[active].has(start.c)){item.hidden=true;continue;}
  const cell=instance.getCellFromCoords(start.c,row);if(!cell?.isConnected){item.hidden=true;continue;}
  const rect=cell.getBoundingClientRect();let width=g.width,height=g.height;
  if(g.to){const endRow=views[active]?orders[active].indexOf(g.to.r):g.to.r,end=endRow>=0?instance.getCellFromCoords(g.to.c,endRow):null;if(end?.isConnected){const e=end.getBoundingClientRect();width=(e.left-rect.left)/zoom+g.to.dx-start.dx;height=(e.top-rect.top)/zoom+g.to.dy-start.dy;}else {const w=model.worksheets[active];width=w.columns.slice(start.c,g.to.c).reduce((n,c)=>n+c.width,0)+g.to.dx-start.dx;height=Array.from({length:Math.max(0,g.to.r-start.r)},(_,i)=>w.rows[start.r+i]?.height||24).reduce((a,b)=>a+b,0)+g.to.dy-start.dy;}}
  width=Math.max(40,Math.min(1600,width||o.width||320));height=Math.max(30,Math.min(1200,height||o.height||200));
  const x=(rect.left-bounds.left)/zoom+start.dx,y=(rect.top-bounds.top)/zoom+start.dy;
  if(x+width<0||y+height<0||x>content.clientWidth||y>content.clientHeight){item.hidden=true;continue;}
  item.hidden=false;item.style.left=(content.scrollLeft+x)+'px';item.style.top=(content.scrollTop+y)+'px';item.style.width=width+'px';item.style.height=height+'px';
  const drawSize=Math.round(width)+'x'+Math.round(height);if(!item.firstChild||item.dataset.renderSize!==drawSize){item.replaceChildren();item.dataset.renderSize=drawSize;if(o.kind==='chart'||o.kind==='shape'){const canvas=make('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',o.title);item.append(canvas);if(o.kind==='shape')window.caSheetCharts.shape(canvas,o);else chart(canvas,o);canvas.title=o.title;}else {const image=make('img');image.alt=o.title;image.src=o.src;item.append(image);}}
 }
}
function detachObjects(){if(objectFrame){cancelAnimationFrame(objectFrame);objectFrame=0;}if(scrollHost)scrollHost.removeEventListener('scroll',scheduleObjects);overlay?.remove();overlay=null;scrollHost=null;}
function attachObjects(){
 detachObjects();
 scrollHost=instances[active]?.content;if(!scrollHost)return;overlay=make('div',undefined,'ca-sheet-overlay');overlay.setAttribute('aria-label','Worksheet drawings');
 model.details[active].objects.forEach((o,i)=>{if(o.geometry&&['chart','image','shape'].includes(o.kind)){const div=make('div',undefined,'ca-sheet-drawing');div.hidden=true;div.dataset.index=String(i);if(o.kind==='shape')div.classList.add('ca-sheet-shape');overlay.append(div);}});
 if(!overlay.childElementCount){overlay=null;return;}
 scrollHost.append(overlay);scrollHost.addEventListener('scroll',scheduleObjects,{passive:true});scheduleObjects();
}
function freezeRows(instance,sheet){
 const d=model?.details[sheet];if(!d?.canFreeze||!instance?.table?.isConnected||instance.table.getBoundingClientRect().width===0)return;
 let top=(instance.table.tHead?.getBoundingClientRect().height||24*sheetZoom)/sheetZoom;
 for(let r=0;r<d.freezeRows;r++){
  const row=instance.rows?.[r]?.element;if(!row?.isConnected)break;if(row.style.display==='none')continue;
  for(const cell of row.cells){cell.classList.add('ca-frozen-row');cell.style.top=top+'px';if(!cell.style.backgroundColor)cell.style.backgroundColor=cell.classList.contains('jss_row')?'#f3f3f3':'#ffffff';if(cell.style.left)cell.style.zIndex='5';}
  top+=(row.getBoundingClientRect().height||24*sheetZoom)/sheetZoom;
 }
}
function setActive(index){if(!Number.isInteger(index)||index<0||index>=model.worksheets.length)return;active=index;clearSelection();applySparkImages(index);instances[index]?.table?.classList.toggle('ca-gridlines-off',!model.details[index].showGridLines);if(scrollHost!==instances[index]?.content)attachObjects();requestAnimationFrame(()=>freezeRows(instances[index],index));if(panel&&panel!=='search')drawPanel();}
// Native CE's open callback does not always supply a numeric sheet index.
// Observe only its header selection, not the entire virtualized worksheet DOM.
function syncActive(){
 const headers=host.querySelector('.jtabs-headers');if(!headers||!model)return;
 const tabs=Array.from(headers.children).filter(el=>!el.classList.contains('jtabs-border')),index=tabs.findIndex(el=>el.classList.contains('jtabs-selected'));
 if(index>=0&&index<model.worksheets.length&&index!==active)setActive(index);
}
function observeTabs(){
 tabObserver?.disconnect();const headers=host.querySelector('.jtabs-headers');if(!headers||typeof MutationObserver==='undefined')return;
 tabObserver=new MutationObserver(syncActive);tabObserver.observe(headers,{attributes:true,attributeFilter:['class'],subtree:true});syncActive();
}
function sparkImage(s){if(!sparkImages.has(s)){const canvas=make('canvas');meta.draw(canvas,s);sparkImages.set(s,canvas.toDataURL('image/png'));}return sparkImages.get(s);}
function applySparkImage(cell,s){cell.style.backgroundImage='url("'+sparkImage(s)+'")';cell.style.backgroundSize='100% 100%';cell.style.backgroundRepeat='no-repeat';}
function applySparkImages(index){
 const instance=instances[index];if(!instance)return;
 const w=model.worksheets[index],order=orders[index];
 for(const [key,spark] of Object.entries(model.details[index].sparklines)){const pos=adv.parseAddress(key),row=views[index]?order.indexOf(pos.r):pos.r;if(row<0||w.data[pos.r]?.[pos.c]!=='')continue;const cell=instance.getCellFromCoords(pos.c,row);if(cell)applySparkImage(cell,spark);}
}
function configFor(index){
 const w=model.worksheets[index],order=orders[index],isOriginal=views[index]===null;
 const result=isOriginal?{...w,data:w.data.map(r=>r.slice()),columns:w.columns.map(c=>({...c})),style:{...w.style},rows:Object.fromEntries(Object.entries(w.rows).map(([k,v])=>[k,{...v}])),mergeCells:{...w.mergeCells}}:adv.projected(w,order);
 const d=model.details[index];if(Object.keys(d.icons).length)result.data.forEach((row,r)=>row.forEach((value,c)=>{const icon=d.icons[adv.address(order[r],c)];if(icon)row[c]=icon+'  '+value;}));result.columns=result.columns.map(c=>({...c}));for(const r of Object.values(result.rows))if(typeof r.height==='number')r.height=r.height+'px';return result;
}
function buildGrid(target=0,after){
 const started=performance.now(),version=++renderVersion;busy=true;if(observer)observer.disconnect();tabObserver?.disconnect();detachObjects();
 if(host.spreadsheet)window.jspreadsheet.destroy(host,true);
 appliedRows=[];appliedCols=[];const worksheets=model.worksheets.map((_,i)=>configFor(i));
 instances=window.jspreadsheet(host,{worksheets,tabs:true,toolbar:false,about:false,allowExport:false,autoIncrement:false,parseFormulas:false,parseHTML:false,contextMenu:()=>[],onbeforepaste:()=>false,allowDeleteWorksheet:false,allowRenameWorksheet:false,allowMoveWorksheet:false,
  onopenworksheet:()=>{if(version===renderVersion)requestAnimationFrame(syncActive);},
  onselection:(instance,x,y,x2=x,y2=y)=>{
   const index=instances.indexOf(instance);if(index<0||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0)return;
   const original=sourceRow(index,y);if(original<0)return;
   if(active!==index)setActive(index);selectedColumn=x;const key=adv.address(original,x);id('formula-address').textContent=key;id('formula-value').textContent=model.details[index].formulas[key]??model.worksheets[index].data[original]?.[x]??'';selected={s:index,r:original,c:x,address:key};
   const note=model.details[index].notes[key],link=model.details[index].links[key];if(note||link)id('formula-value').title=[...(note||[]).map(n=>n.author+': '+n.text),link?.tooltip||link?.target||''].filter(Boolean).join('\n');else id('formula-value').removeAttribute('title');
   if([x2,y2].every(Number.isInteger)&&(x!==x2||y!==y2)){const v=fit.statistics(model.details[index].raw,orders[index],Math.max(0,x),Math.max(0,y),Math.min(model.worksheets[index].columns.length-1,x2),Math.min(orders[index].length-1,y2));const f=n=>Number(n.toPrecision(10)).toLocaleString();id('selection-stats').textContent='Count: '+v.count+(v.numeric?' · Sum: '+f(v.sum)+' · Avg: '+f(v.average):'');}else id('selection-stats').textContent='';
   if(panel==='navigation')drawPanel();
  },
  onload:()=>{
   if(version!==renderVersion)return;
   if(host.tabs?.options)host.tabs.options.allowCreate=false;
   instances.forEach((_,i)=>visibility(i));busy=false;if(target>0)instances[0]?.openWorksheet(target);setActive(target);observeTabs();
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>{freezeRows(instances[active],active);scheduleObjects();});observer.observe(host);}
   timing.gridMs=performance.now()-started;if(!after)timing.initialGridMs=timing.gridMs;if(after)after();else send('ca-sheet-ready',{limited:model.limited});
  }});
 if(!instances)throw Error('Spreadsheet grid could not initialize.');
}
function jump(hit){
 if(busy||!hit||!model.worksheets[hit.s]||hit.r<0||hit.c<0||hit.r>=model.worksheets[hit.s].data.length||hit.c>=model.worksheets[hit.s].columns.length)return;
 const row=views[hit.s]?orders[hit.s].indexOf(hit.r):hit.r;if(row<0||hiddenRows[hit.s].has(hit.r)||hiddenCols[hit.s].has(hit.c)){const status=id('tool-status');if(status)status.textContent='Cell is hidden by the current worksheet view. Reveal or reset it in View settings.';return;}
 const instance=instances[hit.s];if(!instance)return;instance.openWorksheet(hit.s);setActive(hit.s);
 requestAnimationFrame(()=>{
  // CE 5.0.4 keeps native row objects even when lazy loading detaches their DOM.
  const cell=instance.getCellFromCoords(hit.c,row);
  if(cell&&!cell.isConnected&&instance.tbody&&instance.rows){const start=Math.max(0,Math.min(row-35,instance.rows.length-100));instance.tbody.replaceChildren(...instance.rows.slice(start,start+100).map(r=>r.element));}
  const end=hit.end,endRow=end?orders[hit.s].indexOf(end.r):-1;instance.updateSelectionFromCoords(hit.c,row,endRow>=0?Math.min(end.c,model.worksheets[hit.s].columns.length-1):hit.c,endRow>=0?endRow:row);
  cell?.scrollIntoView({block:'nearest',inline:'nearest'});scheduleObjects();freezeRows(instance,hit.s);
 });
}
function showPanel(kind){syncActive();panel=panel===kind?'':kind;panelHost.hidden=!panel;panelHost.dataset.tool=panel;if(panel)drawPanel();else id('print-output').replaceChildren();if(panel==='search')id('sheet-query')?.focus();}
id('tool-close').addEventListener('click',()=>{panel='';panelHost.hidden=true;panelHost.dataset.tool='';id('print-output').replaceChildren();});
function drawSearch(){
 heading.textContent='Find in workbook';
 const input=make('input');input.id='sheet-query';input.type='search';input.placeholder='Cell values or formulas';input.maxLength=128;
 const scope=select([['-1','All worksheets'],...model.details.map((d,i)=>[String(i),d.name])],'-1');
 const status=make('p','','sheet-status');status.id='tool-status';
 const results=make('div',undefined,'sheet-results');
 function run(){queryHits=adv.find(model.worksheets,model.details,input.value,Number(scope.value));hitIndex=-1;results.replaceChildren();status.textContent=queryHits.length?queryHits.length+(queryHits.length===10000?'+':'')+(queryHits.length===1?' match':' matches'):'No matching cells';for(const h of queryHits.slice(0,50)){const b=button(model.details[h.s].name+' · '+h.address+' · '+h.value.slice(0,80),()=>{hitIndex=queryHits.indexOf(h);jump(h);});b.className='sheet-result';results.append(b);}}
 function next(delta){if(!queryHits.length)return;hitIndex=hitIndex<0?(delta<0?queryHits.length-1:0):(hitIndex+delta+queryHits.length)%queryHits.length;const h=queryHits[hitIndex];jump(h);status.textContent=(hitIndex+1)+' of '+queryHits.length+' · '+model.details[h.s].name+' '+h.address;}
 const form=make('form');form.append(field('Find',input),field('Scope',scope),button('Find',run));form.addEventListener('submit',e=>{e.preventDefault();run();});
 const nav=make('div',undefined,'sheet-actions');nav.append(button('Previous',()=>next(-1)),button('Next',()=>next(1)));
 body.append(form,nav,status,results);
}
function drawNavigation(){
 heading.textContent='Workbook navigation';const status=make('p','','sheet-status');status.id='tool-status';const names=model.details.map(d=>d.name);
 const sheetList=make('div',undefined,'sheet-results');names.forEach((name,i)=>sheetList.append(button((i===active?'• ':'')+name,()=>{instances[i]?.openWorksheet(i);setActive(i);})));
 const input=make('input');input.placeholder='A1 or Sheet!A1:B5';input.maxLength=250;const form=make('form');const go=()=>{const t=fit.target(input.value,names,active);if(!t||t.r>=model.worksheets[t.s].data.length||t.c>=model.worksheets[t.s].columns.length){status.textContent='Enter an available worksheet cell or range.';return;}jump(t);};form.append(field('Go to cell or range',input),button('Go',go));form.addEventListener('submit',e=>{e.preventDefault();go();});
 body.append(sheetList,form,status);
 if(owner)drawPerformance();
 if(model.names.length){body.append(make('h3','Defined names'));const items=make('div',undefined,'sheet-results');for(const n of model.names.filter(n=>!n.name.startsWith('_xlnm.')))items.append(button(n.name+' · '+n.ref,()=>jump(n.target)));body.append(items);}
 if(selected){const d=model.details[selected.s],key=selected.address;body.append(make('h3','Selected cell · '+key));for(const note of d.notes[key]||[])body.append(make('p',(note.author?note.author+': ':'')+note.text));const link=d.links[key];if(link){body.append(make('p',link.tooltip||link.target));const t=link.target.startsWith('#')?fit.target(link.target,names,selected.s):null;if(t)body.append(button('Go to linked cell',()=>jump(t)));else body.append(make('p','External links are displayed as text only.'));}
  for(const v of d.validations.filter(v=>v.ranges.some(b=>meta.contains(b,selected.r,selected.c))))validationCard(v);
  const spark=d.sparklines[key];if(spark){body.append(make('h3','Sparkline · '+key),make('p',spark.source));const c=make('canvas');meta.draw(c,spark);c.setAttribute('role','img');c.setAttribute('aria-label','Sparkline: '+spark.values.map(v=>v??'blank').join(', '));c.className='sheet-spark-preview';body.append(c);}
 }
}
// Local, owner-only diagnostics: no cell values, persistent storage or telemetry.
function drawPerformance(){
 const box=make('details',undefined,'sheet-object'),summary=make('summary','Performance diagnostics'),result=make('p','','sheet-status'),run=button('Benchmark active sheet',async()=>{
  const instance=instances[active],content=instance?.content,version=renderVersion,sheet=active;if(!content||busy)return;
  const left=content.scrollLeft,top=content.scrollTop,vertical=Math.max(0,content.scrollHeight-content.clientHeight),horizontal=Math.max(0,content.scrollWidth-content.clientWidth);
  if(!vertical&&!horizontal){result.textContent='This sheet fits in the current viewport. Try a larger worksheet.';return;}
  run.disabled=true;const elapsed=[],next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  try{for(let i=0;i<20;i++){if(active!==sheet||version!==renderVersion||document.hidden)break;const start=performance.now(),fraction=i/19;content.scrollTop=vertical*fraction;content.scrollLeft=horizontal*fraction;await next();await next();elapsed.push(performance.now()-start);}
   if(elapsed.length<20){result.textContent='Benchmark interrupted. Keep the same sheet visible and retry.';return;}
   elapsed.sort((a,b)=>a-b);result.textContent='20 scroll-to-paint samples (two animation frames): median '+Math.round((elapsed[9]+elapsed[10])/2)+' ms, p95 '+Math.round(elapsed[18])+' ms, worst '+Math.round(elapsed[19])+' ms. '+instance.table?.querySelectorAll('tbody tr').length+' currently mounted rows.';
  }finally{if(version===renderVersion&&active===sheet){content.scrollLeft=left;content.scrollTop=top;}run.disabled=false;}
 });
 const round=n=>Number.isFinite(n)?Math.round(n)+' ms':'Not measured';
 const cells=model.worksheets.reduce((n,w)=>n+w.data.length*w.columns.length,0);
 box.append(summary,make('p',model.worksheets.length+' worksheets · '+cells.toLocaleString()+' preview cells · '+Math.round(timing.bytes/1024)+' KiB'),make('p','Parse + adaptation: '+round(timing.parseAndAdaptMs)+' · Initial grid: '+round(timing.initialGridMs)+' · Latest grid: '+round(timing.gridMs)+(timing.worker?' · Worker parsing':' · Main-thread fallback'),'sheet-status'),run,result);body.append(box);
}
function drawVisibility(s){
 const d=model.details[s],w=model.worksheets[s],rows=hiddenRows[s],cols=hiddenCols[s];body.append(make('h3','Row and column visibility'));
 const change=(set,items,hide)=>{for(const n of items){if(hide)set.add(n);else set.delete(n);}visibility(s);drawPanel();};
 body.append(make('p',rows.size+' hidden rows · '+cols.size+' hidden columns','sheet-status'),button('Reveal all rows and columns',()=>{rows.clear();cols.clear();visibility(s);drawPanel();}),button('Restore saved visibility',()=>{hiddenRows[s]=new Set(d.rowMeta.flatMap((m,i)=>m.hidden?[i]:[]));hiddenCols[s]=new Set(d.colMeta.flatMap((m,i)=>m.hidden?[i]:[]));visibility(s);drawPanel();}));
 const rowFreeze=make('input'),colFreeze=make('input');rowFreeze.type=colFreeze.type='number';rowFreeze.min=colFreeze.min='0';rowFreeze.max=String(w.data.length*w.columns.length<=24000?Math.min(20,w.data.length-1):0);rowFreeze.value=String(d.canFreeze?d.freezeRows:0);colFreeze.max=String(Math.min(20,w.columns.length-1));colFreeze.value=String(w.freezeColumns);
 body.append(make('h3','Freeze panes'),field('Top rows',rowFreeze),field('Left columns',colFreeze),button('Apply freeze settings',()=>{if(busy)return;d.freezeRows=Math.max(0,Math.min(Number(rowFreeze.max),Math.trunc(Number(rowFreeze.value)||0)));d.canFreeze=d.freezeRows>0;w.lazyLoading=!d.canFreeze;w.freezeColumns=Math.max(0,Math.min(Number(colFreeze.max),Math.trunc(Number(colFreeze.value)||0)));buildGrid(s,()=>{if(panel==='data')drawPanel();});}));if(Number(rowFreeze.max)===0)body.append(make('p','Large worksheets retain native row virtualization; manual frozen rows are unavailable.','sheet-status'));
 for(const [label,meta,set]of [['Rows',d.rowMeta,rows],['Columns',d.colMeta,cols]])for(const g of fit.groups(meta.map(m=>m.level))){const items=Array.from({length:g.end-g.start+1},(_,i)=>i+g.start),hide=!items.every(n=>set.has(n)),name=label==='Rows'?(g.start+1)+'–'+(g.end+1):adv.address(0,g.start).replace(/1$/,'')+'–'+adv.address(0,g.end).replace(/1$/,'');body.append(button((hide?'Collapse ':'Expand ')+label.toLowerCase()+' '+name+' · level '+g.level,()=>change(set,items,hide)));}
}
function drawData(){
 heading.textContent='Sort and filter';const s=active,w=model.worksheets[s],d=model.details[s],merged=Object.keys(w.mergeCells).length>0;
 drawVisibility(s);
 const tables=d.tables.map((t,i)=>({t,i,scope:adv.tableScope(w,t)})).filter(t=>t.scope);
 const options=[...(!merged?[['-1','Entire worksheet']]:[]),...tables.map(({t,i})=>[String(i),t.name+' · '+t.ref])];
 if(!options.length){body.append(make('p','Sorting and filtering are unavailable on this merged or overlapping layout. Find and summaries remain available.'));return;}
 const choice=tableSelections[s]??options[0][0],table=tables.find(x=>String(x.i)===choice),scope=table?.scope;
 const scopeControl=select(options,choice);
 const reset=()=>{filters[s]=[];sorting[s]=null;views[s]=null;orders[s]=w.data.map((_,i)=>i);buildGrid(s,()=>{if(panel==='data')drawPanel();});};
 if(tables.length){scopeControl.addEventListener('change',()=>{if(busy)return;tableSelections[s]=scopeControl.value;if(views[s])reset();else drawPanel();});body.append(field('Scope',scopeControl));}
 const choices=cols(s).filter(([c])=>!scope||Number(c)>=scope.c0&&Number(c)<=scope.c1),column=select(choices,choices.some(([c])=>Number(c)===selectedColumn)?String(selectedColumn):choices[0][0]),direction=select([['asc','Ascending'],['desc','Descending']]);
 const operation=select([['contains','Contains'],['eq','Equals'],['starts','Starts with'],['blank','Is blank'],['nonblank','Is not blank'],['gte','Number ≥'],['lte','Number ≤']]);
 const value=make('input');value.placeholder='Filter value';value.maxLength=128;
 const count=scope?orders[s].filter(r=>r>=scope.start&&r<=scope.end).length:orders[s].length,total=scope?scope.end-scope.start+1:w.data.length;
 const status=make('p',count+' of '+total+' '+(scope?'table ':'')+'rows shown','sheet-status');
 const keep=make('input');keep.type='number';keep.min='0';keep.max=String(Math.min(20,w.data.length));keep.value=String(views[s]?.keep??Math.max(1,d.freezeRows||0));
 const apply=()=>{const n=Math.max(0,Math.min(20,Number(keep.value)||0));orders[s]=scope?adv.tableOrder(w.data,d.raw,scope,filters[s],sorting[s]):adv.selectRows(w.data,d.raw,{filters:filters[s],sort:sorting[s],keep:n});views[s]={keep:n};buildGrid(s,()=>{if(panel==='data')drawPanel();});};
 const filterList=make('div',undefined,'sheet-results');for(let i=0;i<filters[s].length;i++){const f=filters[s][i];filterList.append(button(adv.address(0,f.column).replace(/1$/,'')+' · '+f.op+' '+f.value+' ×',()=>{if(busy)return;filters[s].splice(i,1);apply();}));}
 if(!scope)body.append(field('Keep top rows unchanged',keep));else body.append(make('p','Only table body rows are sorted or filtered; surrounding rows and merged headings are preserved.','sheet-status'));
 body.append(field('Column',column),field('Sort order',direction),button('Apply sort',()=>{if(busy)return;sorting[s]={column:Number(column.value),direction:direction.value};apply();}),field('Filter',operation),field('Value',value),button('Add filter',()=>{if(busy||filters[s].length>=12)return;filters[s].push({column:Number(column.value),op:operation.value,value:value.value});apply();}),filterList,status,button('Reset original worksheet',()=>{if(!busy)reset();}));
}
function chart(canvas,object){window.caSheetCharts.render(canvas,object);}
function validationCard(v){
 const card=make('section',undefined,'sheet-object');card.append(make('strong','Validation · '+v.ref),make('p',v.type+(v.type==='list'?'':' · '+v.operator)+(v.allowBlank?' · Blank allowed':'')));
 if(v.literal)card.append(make('p','Allowed values: '+v.literal.join(', ')));
 else if(v.formula1||v.formula2)card.append(make('p','Saved rule: '+[v.formula1,v.formula2].filter(Boolean).join(' — ')));
 if(v.promptTitle||v.prompt)card.append(make('p',[v.promptTitle,v.prompt].filter(Boolean).join(': ')));
 if(v.errorTitle||v.error)card.append(make('p',[v.errorTitle,v.error].filter(Boolean).join(': ')));
 body.append(card);
}
function drawObjects(){
 heading.textContent='Workbook objects and summaries';const s=active,w=model.worksheets[s],d=model.details[s];
 for(const object of d.objects){const card=make('section',undefined,'sheet-object');card.append(make('strong',object.title));if(object.kind==='chart'){const c=make('canvas');c.setAttribute('role','img');c.setAttribute('aria-label',object.title+' · cached '+object.type+' chart');card.append(c);chart(c,object);const detail=make('details');detail.append(make('summary','Chart data'));const table=make('table');for(const series of object.series){const tr=make('tr');tr.append(make('th',series.name),make('td',series.values.slice(0,200).map(v=>v??'—').join(', ')));table.append(tr);}detail.append(table);card.append(detail);}
  else if(object.kind==='shape'){const c=make('canvas');c.setAttribute('role','img');c.setAttribute('aria-label',object.title);card.append(c);window.caSheetCharts.shape(c,object);}
  else if(object.kind==='image'){const img=make('img');img.alt=object.title;img.src=object.src;card.append(img);}
  else if(object.kind==='pivot')card.append(make('p','Saved pivot result: '+object.range+' (not recalculated)'));
  else card.append(make('p','This chart type or source data is not supported in preview.'));
  if(object.position)card.append(button('Go to worksheet location',()=>jump({s,...object.position})));body.append(card);
 }
 if(d.tables.length){body.append(make('h3','Excel tables'));for(const t of d.tables){const card=make('section',undefined,'sheet-object');card.append(make('strong',t.name),make('p',t.ref+' · '+(t.range.r1-t.range.r0+1)+' rows · '+(t.range.c1-t.range.c0+1)+' columns'),make('p',t.columns.join(' · ')));if(t.style)card.append(make('p','Saved style: '+t.style+(t.rowStripes?' · Banded rows':'')+(t.columnStripes?' · Banded columns':''),'sheet-status'));if(t.filter)card.append(make('p','Saved table filter. Use Sort and filter for a temporary worksheet view.','sheet-status'));card.append(button('Go to table',()=>jump({s,r:t.range.r0,c:t.range.c0,end:{r:t.range.r1,c:t.range.c1}})));body.append(card);}}
 if(d.validations.length){body.append(make('h3','Input rules'),make('p','Saved rules are displayed for inspection; inputs remain read-only.','sheet-status'));for(const v of d.validations.slice(0,50))validationCard(v);if(d.validations.length>50)body.append(make('p','First 50 rules shown. Select a cell to inspect its rules.','sheet-status'));}
 if(Object.keys(d.sparklines).length){body.append(make('h3','Sparklines'));for(const [key,spark] of Object.entries(d.sparklines).slice(0,30)){const card=make('section',undefined,'sheet-object'),c=make('canvas');meta.draw(c,spark);c.setAttribute('role','img');c.setAttribute('aria-label',key+' sparkline: '+spark.values.map(v=>v??'blank').join(', '));card.append(make('strong',key+' · '+spark.type),c,make('p',spark.source),button('Go to cell',()=>jump({s,...adv.parseAddress(key)})));body.append(card);}}
 const title=make('h3','Create temporary summary'),tableSource=d.tables.find(t=>t.range.r1<w.data.length&&t.range.c1<w.columns.length),range=make('input'),header=make('input');
 const first=tableSource?.range.c0??0,last=tableSource?.range.c1??w.columns.length-1,bodyStart=tableSource?tableSource.range.r0+(tableSource.header?1:0):1,bodyEnd=tableSource?tableSource.range.r1-(tableSource.totals?1:0):w.data.length-1;
 range.value=tableSource?adv.address(tableSource.range.r0,first)+':'+adv.address(bodyEnd,last):adv.address(0,0)+':'+adv.address(w.data.length-1,w.columns.length-1);range.maxLength=250;header.type='checkbox';header.checked=tableSource?tableSource.header:true;
 const numeric=cols(s).map(([c])=>Number(c)).find(c=>c>=first&&c<=last&&d.raw.slice(bodyStart,bodyEnd+1).some(row=>typeof row[c]==='number'));
 const group=select(cols(s),String(first)),cross=select([['-1','None'],...cols(s)],'-1'),value=select(cols(s),String(numeric??Math.min(first+1,last))),method=select([['sum','Sum'],['count','Count nonempty'],['average','Average'],['min','Minimum'],['max','Maximum']]);const result=make('div',undefined,'sheet-summary');
 body.append(title,field('Source range (original worksheet)',range),field('First row is a header',header),field('Group by',group),field('Column grouping',cross),field('Values',value),field('Calculation',method),button('Summarize',()=>{
  const target=fit.target(range.value,model.details.map(n=>n.name),s),g=Number(group.value),c=Number(cross.value),v=Number(value.value),source=target?.s===s?adv.summarySource(w.data,d.raw,target,header.checked,[g,v,...(c>=0?[c]:[])]):null;
  if(!source){result.replaceChildren(make('p','Choose a valid source range with data rows and columns inside that range.','sheet-status'));return;}
  if(c>=0){const summary=fit.crossTab(source.data,source.raw,g,c,v,method.value,0),table=make('table'),head=make('tr');head.append(make('th','Group'));summary.columns.forEach(v=>head.append(make('th',v)));table.append(head);for(const item of summary.rows){const row=make('tr');row.append(make('th',item.label));item.values.forEach(v=>row.append(make('td',v===null?'—':Number(v.toPrecision(12)).toLocaleString())));table.append(row);}result.replaceChildren(table);if(summary.limited)result.append(make('p','Limited to 50 groups per dimension.'));return;}
  const summary=adv.cachedPivot(source.data,source.raw,g,v,method.value,0);
  const table=make('table');const h=make('tr');h.append(make('th','Group'),make('th',method.selectedOptions[0].textContent));table.append(h);for(const item of summary.slice(0,200)){const row=make('tr');row.append(make('th',item.label),make('td',item.value===null?'—':Number(item.value.toPrecision(12)).toLocaleString()));table.append(row);}result.replaceChildren(table);if(summary.length>200)result.append(make('p','First 200 groups shown.'));
 }),result);
}
function drawPrint(){
 heading.textContent='Print layout preview';const d=model.details[active],w=model.worksheets[active],saved=model.names.find(n=>/^(?:_xlnm\.)?print_area$/i.test(n.name)&&n.target.s===active),setup=d.printSetup||{};
 const range=make('input');range.value=saved?saved.ref:adv.address(0,0)+':'+adv.address(Math.min(w.data.length-1,499),Math.min(w.columns.length-1,59));range.maxLength=250;
 const orientation=select([['portrait','Portrait'],['landscape','Landscape']],d.orientation==='landscape'?'landscape':'portrait'),paper=select([['9','A4'],['1','Letter'],['5','Legal'],['8','A3'],['11','A5']],String(window.caSheetPrint.papers[setup.paper]?setup.paper:9)),scaling=select([['saved','Workbook settings'],['actual','Actual size (100%)'],['width','Fit to width'],['page','Fit to one page']],'saved'),preview=make('div',undefined,'sheet-print-preview'),settings=make('div',undefined,'sheet-print-settings'),stage=make('div',undefined,'sheet-print-stage'),status=make('p','','sheet-status');
 const render=()=>{const t=fit.target(range.value,model.details.map(n=>n.name),active);preview.replaceChildren();const print=id('print-output');print.replaceChildren();if(!t||t.s!==active){status.textContent='Choose a range in the current worksheet.';return;}const r0=Math.min(t.r,t.end.r),r1=Math.min(w.data.length-1,Math.max(t.r,t.end.r)),c0=Math.min(t.c,t.end.c),c1=Math.min(w.columns.length-1,Math.max(t.c,t.end.c));if(r0>r1||c0>c1||r1-r0>=500||c1-c0>=60||(r1-r0+1)*(c1-c0+1)>12000){status.textContent='Preview up to 500 rows, 60 columns and 12,000 cells at a time.';return;}
  const options={...setup,paper:Number(paper.value),orientation:orientation.value,margins:d.printMargins,objects:d.objects};
  if(scaling.value!=='saved')Object.assign(options,{scale:100,fitWidth:scaling.value==='actual'?0:1,fitHeight:scaling.value==='page'?1:0,rowBreaks:[],colBreaks:[]});
  const layout=window.caSheetPrint.paginate(w,{r0,r1,c0,c1},hiddenRows[active],hiddenCols[active],options);
  if(!layout.pages.length){status.textContent=layout.limited?'More than 100 pages. Choose a smaller range or fit to width.':'No visible cells in this range.';return;}
  preview.dataset.orientation=orientation.value;preview.style.width=layout.width+'px';const drawingImages=new Map();
  for(const page of layout.pages){
   const sheet=make('div',undefined,'sheet-print-page'),clip=make('div',undefined,'sheet-print-clip'),surface=make('div',undefined,'sheet-print-surface'),table=make('table',undefined,'sheet-print-table'),colgroup=make('colgroup');
   sheet.style.width=layout.width+'px';sheet.style.height=layout.height+'px';sheet.style.padding=['top','right','bottom','left'].map(k=>layout.margins[k]+'px').join(' ');
   clip.style.width=(layout.width-layout.margins.left-layout.margins.right)+'px';clip.style.height=(layout.height-layout.margins.top-layout.margins.bottom)+'px';surface.style.width=page.contentWidth+'px';surface.style.height=page.contentHeight+'px';surface.style.transform='scale('+layout.scale+')';
   for(const c of page.layout.columns){const col=make('col');col.style.width=w.columns[c].width+'px';colgroup.append(col);}table.append(colgroup);table.dataset.gridlines=String(options.gridLines===true);
   for(const row of page.layout.rows){const tr=make('tr');tr.style.height=(w.rows[row.r]?.height||24)+'px';for(const cell of row.cells){const src=cell.source,td=make('td'),value=make('div',w.data[src.r]?.[src.c]||'','sheet-print-cell');td.append(value);td.rowSpan=src.rowSpan;td.colSpan=src.colSpan;const key=adv.address(src.r,src.c),style=w.style[key];if(style)td.style.cssText=style;if(d.sparklines[key]&&!td.textContent)applySparkImage(td,d.sparklines[key]);if(d.icons[key])value.textContent=d.icons[key]+' '+value.textContent;const rowIndex=page.layout.rows.indexOf(row);value.style.maxHeight=Math.max(1,page.layout.rows.slice(rowIndex,rowIndex+src.rowSpan).reduce((sum,item)=>sum+(w.rows[item.r]?.height||24),0)-7)+'px';tr.append(td);}table.append(tr);}
   surface.append(table);clip.append(surface);sheet.append(clip);preview.append(sheet);
   for(const item of page.drawings){const o=d.objects[item.index],drawing=make('div',undefined,'sheet-print-drawing');Object.assign(drawing.style,{left:item.x+'px',top:item.y+'px',width:item.width+'px',height:item.height+'px'});surface.append(drawing);
    const image=make('img');image.alt=o.title;if(o.kind==='image')image.src=o.src;else{if(!drawingImages.has(item.index)){const canvas=make('canvas');canvas.style.width=Math.min(900,item.width)+'px';canvas.style.height=Math.min(700,item.height)+'px';drawing.append(canvas);if(o.kind==='shape')window.caSheetCharts.shape(canvas,o);else chart(canvas,o);drawingImages.set(item.index,canvas.toDataURL('image/png'));canvas.remove();}image.src=drawingImages.get(item.index);}drawing.append(image);
   }
   if(owner)print.append(sheet.cloneNode(true));
  }
  if(owner){const rule=make('style');rule.textContent='@page {size:'+layout.width+'px '+layout.height+'px;margin:0}';print.append(rule);}
  status.textContent=layout.pages.length+' page'+(layout.pages.length===1?'':'s')+' · '+Math.round(layout.scale*100)+'% scale. Saved settings and supported drawings are used; browser and Excel pagination may differ.';
 };
 settings.append(field('Print range',range),field('Paper size',paper),field('Orientation',orientation),field('Scaling',scaling),button('Update preview',render),status);stage.append(preview);body.append(settings,stage);
 if(owner)settings.append(button('Print / Save as PDF',async()=>{render();const print=id('print-output');if(!print.querySelector('.sheet-print-page'))return;await Promise.all(Array.from(print.querySelectorAll('img'),image=>image.decode().catch(()=>{})));window.print();}));
 render();
}
function drawPanel(){if(panel!=='print')id('print-output').replaceChildren();body.replaceChildren();if(panel==='search')drawSearch();else if(panel==='data')drawData();else if(panel==='objects')drawObjects();else if(panel==='navigation')drawNavigation();else if(panel==='print')drawPrint();}
// Load the real Odoo/Chart.js chart engine only for workbooks with supported charts.
function loadChartEngine(){
 if(window.Chart)return Promise.resolve(true);
 return new Promise(resolve=>{
  const script=document.createElement('script');let finished=false;
  const done=ok=>{if(finished)return;finished=true;clearTimeout(timer);script.onload=script.onerror=null;resolve(ok);};
  const timer=setTimeout(()=>done(false),8000);
  script.src='./5.0.4-0.20.3-cp1/chartjs-4.5.0.js';script.onload=()=>done(!!window.Chart);script.onerror=()=>done(false);document.head.append(script);
 });
}
async function parseOffThread(buffer,format){
 if(typeof Worker==='undefined'||typeof Blob==='undefined')return null;
 // Worker stays inside the opaque-origin sandbox. It imports only the same pinned parser.
 const url=new URL('./5.0.4-0.20.3-cp1/xlsx.js',document.baseURI).href;
 const code='self.onmessage=function(e){try{importScripts('+JSON.stringify(url)+');const input=e.data.format==="csv"?new TextDecoder("utf-8",{fatal:true}).decode(e.data.buffer):e.data.buffer;const book=self.XLSX.read(input,{raw:e.data.format==="csv",...(e.data.format==="csv"?{FS:","}:{}),type:e.data.format==="csv"?"string":"array",sheetRows:2001,cellDates:false,cellHTML:false,cellFormula:true,cellStyles:true,cellNF:true,bookVBA:false,bookFiles:true});self.postMessage({book});}catch(e){self.postMessage({failed:true});}}';
 let worker,blobUrl;try{blobUrl=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));worker=new Worker(blobUrl);return await new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),8000);const done=v=>{clearTimeout(timer);resolve(v);};worker.onmessage=e=>done(e.data?.book||null);worker.onerror=e=>{e.preventDefault();done(null);};worker.onmessageerror=()=>done(null);const copy=buffer.slice(0);worker.postMessage({buffer:copy,format},[copy]);});}catch{return null;}finally{worker?.terminate();if(blobUrl)URL.revokeObjectURL(blobUrl);}
}
window.addEventListener('message',async event=>{
 if(event.source!==parent||event.origin!==parentOrigin)return;
 const message=event.data;
 if(message?.type==='ca-sheet-theme'){document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';sheetZoom=meta.viewport(1,1,(Number(message.zoom)||100)/100).scale;resizeSurface();return;}
 if(message?.type==='ca-sheet-tool'&&opened&&!busy&&['search','data','objects','navigation','print'].includes(message.tool)){showPanel(message.tool);return;}
 if(opened||message?.type!=='ca-sheet-open'||!(message.buffer instanceof ArrayBuffer))return;
 opened=true;owner=message.owner===true;resizeSurface();document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';
 try{if(!window.XLSX||!window.jspreadsheet||!adv||!fit)throw Error('Spreadsheet engine could not load.');
  const started=performance.now(),parsed=await parseOffThread(message.buffer,message.format),adapted=performance.now();model=window.caSpreadsheetWorkbookOptions(window.XLSX,message.buffer,message.format,parsed);Object.assign(timing,{format:message.format,bytes:message.buffer.byteLength,worker:!!parsed,parseAndAdaptMs:performance.now()-started,workerMs:parsed?adapted-started:null});if(model.details.some(d=>d.objects.some(o=>o.kind==='chart'&&o.type!=='stock')))await loadChartEngine();hiddenRows=model.details.map(d=>new Set(d.rowMeta.flatMap((m,i)=>m.hidden?[i]:[])));hiddenCols=model.details.map(d=>new Set(d.colMeta.flatMap((m,i)=>m.hidden?[i]:[])));orders=model.worksheets.map(w=>w.data.map((_,i)=>i));views=orders.map(()=>null);filters=orders.map(()=>[]);sorting=orders.map(()=>null);tableSelections=orders.map(()=>null);buildGrid();
 }catch(error){send('ca-sheet-error',{message:error instanceof Error?error.message:'Spreadsheet could not load.'});}
});
document.addEventListener('copy',event=>{if(!owner){event.preventDefault();event.stopImmediatePropagation();}},true);
document.addEventListener('keydown',event=>{if(!owner&&(event.ctrlKey||event.metaKey)&&['c','x','s','p'].includes(event.key.toLowerCase())){event.preventDefault();event.stopImmediatePropagation();}},true);


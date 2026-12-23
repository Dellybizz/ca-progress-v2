// Sandboxed, read-only CA Progress workbook surface. Native CE grid remains the only worksheet renderer.
let opened=false,owner=false,model=null,instances=[],active=0,busy=false,panel='',queryHits=[],hitIndex=-1,selectedColumn=0;
let orders=[],views=[],filters=[],sorting=[],hiddenRows=[],hiddenCols=[],appliedRows=[],appliedCols=[],selected=null,renderVersion=0,observer=null,overlay=null,objectFrame=0,scrollHost=null;
const parentOrigin=new URL(document.referrer).origin;
const send=(type,extra={})=>parent.postMessage({type,...extra},parentOrigin);
const id=name=>document.getElementById(name),adv=window.caSheetAdvanced,fit=window.caSheetFidelity;
const make=(tag,label,cls)=>{const node=document.createElement(tag);if(label!==undefined)node.textContent=label;if(cls)node.className=cls;return node;};
const host=id('grid'),body=id('tool-body'),heading=id('tool-heading'),panelHost=id('tools');
function button(label,action){const b=make('button',label);b.type='button';b.addEventListener('click',action);return b;}
function field(label,control){const row=make('label',undefined,'sheet-field');row.append(make('span',label),control);return row;}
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
function scheduleObjects(){if(objectFrame)return;objectFrame=requestAnimationFrame(()=>{objectFrame=0;positionObjects();});}
function positionObjects(){
 const instance=instances[active],content=instance?.content;if(!content?.isConnected||!overlay||scrollHost!==content)return;
 const bounds=content.getBoundingClientRect(),zoom=content.offsetWidth?bounds.width/content.offsetWidth:1;
 if(!zoom||!Number.isFinite(zoom))return;
 for(const item of overlay.children){const o=model.details[active].objects[Number(item.dataset.index)],g=o.geometry,start=g?.from,row=start&&orders[active].indexOf(start.r);
  if(!start||row<0||views[active]||hiddenRows[active].has(start.r)||hiddenCols[active].has(start.c)){item.hidden=true;continue;}
  const cell=instance.getCellFromCoords(start.c,row);if(!cell?.isConnected){item.hidden=true;continue;}
  const rect=cell.getBoundingClientRect();let width=g.width,height=g.height;
  if(g.to){const endRow=orders[active].indexOf(g.to.r),end=endRow>=0?instance.getCellFromCoords(g.to.c,endRow):null;if(end?.isConnected){const e=end.getBoundingClientRect();width=(e.left-rect.left)/zoom+g.to.dx-start.dx;height=(e.top-rect.top)/zoom+g.to.dy-start.dy;}else {const w=model.worksheets[active];width=w.columns.slice(start.c,g.to.c).reduce((n,c)=>n+c.width,0)+g.to.dx-start.dx;height=Array.from({length:Math.max(0,g.to.r-start.r)},(_,i)=>w.rows[start.r+i]?.height||24).reduce((a,b)=>a+b,0)+g.to.dy-start.dy;}}
  width=Math.max(40,Math.min(1600,width||o.width||320));height=Math.max(30,Math.min(1200,height||o.height||200));
  const x=(rect.left-bounds.left)/zoom+start.dx,y=(rect.top-bounds.top)/zoom+start.dy;
  if(x+width<0||y+height<0||x>content.clientWidth||y>content.clientHeight){item.hidden=true;continue;}
  item.hidden=false;item.style.left=(content.scrollLeft+x)+'px';item.style.top=(content.scrollTop+y)+'px';item.style.width=width+'px';item.style.height=height+'px';
  if(!item.firstChild){if(o.kind==='chart'){const canvas=make('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label',o.title);item.append(canvas);chart(canvas,o);canvas.title=o.title;}else {const image=make('img');image.alt=o.title;image.src=o.src;item.append(image);}}
 }
}
function attachObjects(){
 if(scrollHost)scrollHost.removeEventListener('scroll',scheduleObjects);overlay?.remove();overlay=null;
 scrollHost=instances[active]?.content;if(!scrollHost)return;overlay=make('div',undefined,'ca-sheet-overlay');overlay.setAttribute('aria-label','Worksheet drawings');
 model.details[active].objects.forEach((o,i)=>{if(o.geometry&&['chart','image'].includes(o.kind)){const div=make('div',undefined,'ca-sheet-drawing');div.hidden=true;div.dataset.index=String(i);overlay.append(div);}});
 scrollHost.append(overlay);scrollHost.addEventListener('scroll',scheduleObjects,{passive:true});scheduleObjects();
}
function freezeRows(instance,sheet){
 const d=model.details[sheet];if(!d.canFreeze||!instance?.table?.isConnected||instance.table.getBoundingClientRect().width===0)return;
 let top=instance.table.tHead?.getBoundingClientRect().height||24;
 for(let r=0;r<d.freezeRows;r++){
  const row=instance.rows?.[r]?.element;if(!row?.isConnected)break;if(row.style.display==='none')continue;
  for(const cell of row.cells){cell.classList.add('ca-frozen-row');cell.style.top=top+'px';if(!cell.style.backgroundColor)cell.style.backgroundColor=cell.classList.contains('jss_row')?'#f3f3f3':'#ffffff';if(cell.style.left)cell.style.zIndex='5';}
  top+=row.getBoundingClientRect().height||24;
 }
}
function setActive(index){if(!Number.isInteger(index)||index<0||index>=model.worksheets.length)return;active=index;clearSelection();if(scrollHost!==instances[index]?.content||!overlay)attachObjects();requestAnimationFrame(()=>freezeRows(instances[index],index));if(panel&&panel!=='search')drawPanel();}
function configFor(index){
 const w=model.worksheets[index],order=orders[index],isOriginal=views[index]===null;
 const result=isOriginal?{...w,data:w.data.map(r=>r.slice()),columns:w.columns.map(c=>({...c})),style:{...w.style},rows:Object.fromEntries(Object.entries(w.rows).map(([k,v])=>[k,{...v}])),mergeCells:{...w.mergeCells}}:adv.projected(w,order);
 const d=model.details[index];result.data.forEach((row,r)=>row.forEach((value,c)=>{const icon=d.icons[adv.address(order[r],c)];if(icon)row[c]=icon+'  '+value;}));result.columns=result.columns.map(c=>({...c}));for(const r of Object.values(result.rows))if(typeof r.height==='number')r.height=r.height+'px';return result;
}
function buildGrid(target=0,after){
 const version=++renderVersion;busy=true;if(observer)observer.disconnect();if(scrollHost)scrollHost.removeEventListener('scroll',scheduleObjects);overlay?.remove();overlay=null;
 if(host.spreadsheet)window.jspreadsheet.destroy(host,true);
 appliedRows=[];appliedCols=[];const worksheets=model.worksheets.map((_,i)=>configFor(i));
 instances=window.jspreadsheet(host,{worksheets,tabs:true,toolbar:false,about:false,allowExport:false,autoIncrement:false,parseFormulas:false,parseHTML:false,contextMenu:()=>[],onbeforepaste:()=>false,allowDeleteWorksheet:false,allowRenameWorksheet:false,allowMoveWorksheet:false,
  onopenworksheet:(_,index)=>{if(version===renderVersion)setActive(index);},
  onselection:(instance,x,y,x2=x,y2=y)=>{
   const index=instances.indexOf(instance);if(index<0||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0)return;
   const original=sourceRow(index,y);if(original<0)return;
   active=index;selectedColumn=x;const key=adv.address(original,x);id('formula-address').textContent=key;id('formula-value').textContent=model.details[index].formulas[key]??model.worksheets[index].data[original]?.[x]??'';selected={s:index,r:original,c:x,address:key};
   const note=model.details[index].notes[key],link=model.details[index].links[key];if(note||link)id('formula-value').title=[...(note||[]).map(n=>n.author+': '+n.text),link?.tooltip||link?.target||''].filter(Boolean).join('\n');else id('formula-value').removeAttribute('title');
   if([x2,y2].every(Number.isInteger)&&(x!==x2||y!==y2)){const v=fit.statistics(model.details[index].raw,orders[index],Math.max(0,x),Math.max(0,y),Math.min(model.worksheets[index].columns.length-1,x2),Math.min(orders[index].length-1,y2));const f=n=>Number(n.toPrecision(10)).toLocaleString();id('selection-stats').textContent='Count: '+v.count+(v.numeric?' · Sum: '+f(v.sum)+' · Avg: '+f(v.average):'');}else id('selection-stats').textContent='';
   if(panel==='navigation')drawPanel();
  },
  onload:()=>{
   if(version!==renderVersion)return;
   if(host.tabs?.options)host.tabs.options.allowCreate=false;
   instances.forEach((_,i)=>visibility(i));busy=false;if(target>0)instances[0]?.openWorksheet(target);setActive(target);
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>{freezeRows(instances[active],active);scheduleObjects();});observer.observe(host);}
   if(after)after();else send('ca-sheet-ready',{limited:model.limited});
  }});
 if(!instances)throw Error('Spreadsheet grid could not initialize.');
}
function jump(hit){
 if(busy||!hit||!model.worksheets[hit.s]||hit.r<0||hit.c<0||hit.r>=model.worksheets[hit.s].data.length||hit.c>=model.worksheets[hit.s].columns.length)return;
 const row=orders[hit.s].indexOf(hit.r);if(row<0||hiddenRows[hit.s].has(hit.r)||hiddenCols[hit.s].has(hit.c)){const status=id('tool-status');if(status)status.textContent='Cell is hidden by the current worksheet view. Reveal or reset it in View settings.';return;}
 const instance=instances[hit.s];if(!instance)return;instance.openWorksheet(hit.s);setActive(hit.s);
 requestAnimationFrame(()=>{
  // CE 5.0.4 keeps native row objects even when lazy loading detaches their DOM.
  const cell=instance.getCellFromCoords(hit.c,row);
  if(cell&&!cell.isConnected&&instance.tbody&&instance.rows){const start=Math.max(0,Math.min(row-35,instance.rows.length-100));instance.tbody.replaceChildren(...instance.rows.slice(start,start+100).map(r=>r.element));}
  const end=hit.end,endRow=end?orders[hit.s].indexOf(end.r):-1;instance.updateSelectionFromCoords(hit.c,row,endRow>=0?Math.min(end.c,model.worksheets[hit.s].columns.length-1):hit.c,endRow>=0?endRow:row);
  cell?.scrollIntoView({block:'nearest',inline:'nearest'});scheduleObjects();freezeRows(instance,hit.s);
 });
}
function showPanel(kind){panel=panel===kind?'':kind;panelHost.hidden=!panel;if(panel)drawPanel();if(panel==='search')id('sheet-query')?.focus();}
id('tool-close').addEventListener('click',()=>{panel='';panelHost.hidden=true;id('print-output').replaceChildren();});
function drawSearch(){
 heading.textContent='Find in workbook';
 const input=make('input');input.id='sheet-query';input.type='search';input.placeholder='Cell values or formulas';input.maxLength=128;
 const scope=select([['-1','All worksheets'],...model.details.map((d,i)=>[String(i),d.name])],'-1');
 const status=make('p','','sheet-status');status.id='tool-status';
 const results=make('div',undefined,'sheet-results');
 function run(){queryHits=adv.find(model.worksheets,model.details,input.value,Number(scope.value));hitIndex=-1;results.replaceChildren();status.textContent=queryHits.length?queryHits.length+(queryHits.length===10000?'+':'')+' matches':'No matching cells';for(const h of queryHits.slice(0,50)){const b=button(model.details[h.s].name+' · '+h.address+' · '+h.value.slice(0,80),()=>{hitIndex=queryHits.indexOf(h);jump(h);});b.className='sheet-result';results.append(b);}}
 function next(delta){if(!queryHits.length)return;hitIndex=(hitIndex+delta+queryHits.length)%queryHits.length;const h=queryHits[hitIndex];jump(h);status.textContent=(hitIndex+1)+' of '+queryHits.length+' · '+model.details[h.s].name+' '+h.address;}
 const form=make('form');form.append(field('Find',input),field('Scope',scope),button('Find',run));form.addEventListener('submit',e=>{e.preventDefault();run();});
 const nav=make('div',undefined,'sheet-actions');nav.append(button('Previous',()=>next(-1)),button('Next',()=>next(1)));
 body.append(form,nav,status,results);
}
function drawNavigation(){
 heading.textContent='Workbook navigation';const status=make('p','','sheet-status');status.id='tool-status';const names=model.details.map(d=>d.name);
 const sheetList=make('div',undefined,'sheet-results');names.forEach((name,i)=>sheetList.append(button((i===active?'• ':'')+name,()=>{instances[i]?.openWorksheet(i);setActive(i);})));
 const input=make('input');input.placeholder='A1 or Sheet!A1:B5';input.maxLength=250;const form=make('form');const go=()=>{const t=fit.target(input.value,names,active);if(!t||t.r>=model.worksheets[t.s].data.length||t.c>=model.worksheets[t.s].columns.length){status.textContent='Enter an available worksheet cell or range.';return;}jump(t);};form.append(field('Go to cell or range',input),button('Go',go));form.addEventListener('submit',e=>{e.preventDefault();go();});
 body.append(sheetList,form,status);
 if(model.names.length){body.append(make('h3','Defined names'));const items=make('div',undefined,'sheet-results');for(const n of model.names.filter(n=>!n.name.startsWith('_xlnm.')))items.append(button(n.name+' · '+n.ref,()=>jump(n.target)));body.append(items);}
 if(selected){const d=model.details[selected.s],key=selected.address;body.append(make('h3','Selected cell · '+key));for(const note of d.notes[key]||[])body.append(make('p',(note.author?note.author+': ':'')+note.text));const link=d.links[key];if(link){body.append(make('p',link.tooltip||link.target));const t=link.target.startsWith('#')?fit.target(link.target,names,selected.s):null;if(t)body.append(button('Go to linked cell',()=>jump(t)));else body.append(make('p','External links are displayed as text only.'));}}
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
 heading.textContent='Sort and filter';const s=active,w=model.worksheets[s],d=model.details[s];
 drawVisibility(s);if(Object.keys(w.mergeCells).length){body.append(make('p','Sorting and filtering are disabled on merged layouts to preserve accounting statements. Find and summaries remain available.'));return;}
 const choices=cols(s),column=select(choices,String(Math.min(selectedColumn,choices.length-1))),direction=select([['asc','Ascending'],['desc','Descending']]);
 const operation=select([['contains','Contains'],['eq','Equals'],['starts','Starts with'],['blank','Is blank'],['nonblank','Is not blank'],['gte','Number ≥'],['lte','Number ≤']]);
 const value=make('input');value.placeholder='Filter value';value.maxLength=128;
 const status=make('p',orders[s].length+' of '+w.data.length+' rows shown','sheet-status');
 const keep=make('input');keep.type='number';keep.min='0';keep.max=String(Math.min(20,w.data.length));keep.value=String(views[s]?.keep??Math.max(1,d.freezeRows||0));
 const apply=()=>{const n=Math.max(0,Math.min(20,Number(keep.value)||0));orders[s]=adv.selectRows(w.data,d.raw,{filters:filters[s],sort:sorting[s],keep:n});views[s]={keep:n};buildGrid(s,()=>{if(panel==='data')drawPanel();});};
 const filterList=make('div',undefined,'sheet-results');for(let i=0;i<filters[s].length;i++){const f=filters[s][i];filterList.append(button(adv.address(0,f.column).replace(/1$/,'')+' · '+f.op+' '+f.value+' ×',()=>{if(busy)return;filters[s].splice(i,1);apply();}));}
 body.append(field('Keep top rows unchanged',keep),field('Column',column),field('Sort order',direction),button('Apply sort',()=>{if(busy)return;sorting[s]={column:Number(column.value),direction:direction.value};apply();}),field('Filter',operation),field('Value',value),button('Add filter',()=>{if(busy||filters[s].length>=12)return;filters[s].push({column:Number(column.value),op:operation.value,value:value.value});apply();}),filterList,status,button('Reset original worksheet',()=>{if(busy)return;filters[s]=[];sorting[s]=null;views[s]=null;orders[s]=w.data.map((_,i)=>i);buildGrid(s,()=>{if(panel==='data')drawPanel();});}));
}
function chart(canvas,object){
 const w=580,h=260;canvas.width=w*2;canvas.height=h*2;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.scale(2,2);ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.font='11px system-ui';ctx.fillStyle='#334155';
 const colors=['#19805b','#2563eb','#e49b27','#d44d61','#7656c7','#1ba4b2','#8b6b4e','#64748b'];const ser=object.series.slice(0,8);
 if(object.type==='pie'||object.type==='doughnut'){
  const m=ser[0]?.values||[],total=m.reduce((sum,v)=>sum+(typeof v==='number'&&v>0?v:0),0);let angle=-Math.PI/2;if(!total)return;
  m.forEach((v,i)=>{if(!(v>0))return;const end=angle+v/total*Math.PI*2;ctx.beginPath();ctx.moveTo(175,130);ctx.arc(175,130,100,angle,end);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();angle=end;});
  if(object.type==='doughnut'){ctx.beginPath();ctx.arc(175,130,50,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();}
  m.slice(0,12).forEach((v,i)=>{ctx.fillStyle=colors[i%colors.length];ctx.fillRect(300,20+i*18,10,10);ctx.fillStyle='#334155';ctx.fillText((ser[0].categories[i]||'Item '+(i+1)).slice(0,22)+' '+(100*(v||0)/total).toFixed(1)+'%',316,30+i*18);});return;
 }
 const all=ser.flatMap(s=>s.values).filter(v=>typeof v==='number'&&Number.isFinite(v));if(!all.length)return;
 const min=Math.min(0,...all),max=Math.max(0,...all),span=max-min||1,n=Math.min(60,Math.max(...ser.map(s=>s.values.length))),left=58,right=w-16,top=12,bottom=h-42,dx=(right-left)/Math.max(1,n),y=v=>bottom-(v-min)/span*(bottom-top);
 if(object.type==='bar'&&object.horizontal){const count=Math.min(n,20),dy=(bottom-top)/Math.max(1,count),xx=v=>left+(v-min)/span*(right-left);ser.forEach((s,k)=>{ctx.fillStyle=s.color||colors[k%colors.length];s.values.slice(0,count).forEach((v,i)=>{if(typeof v!=='number'||!Number.isFinite(v))return;const bh=dy*.8/ser.length;ctx.fillRect(Math.min(xx(0),xx(v)),top+i*dy+bh*k,Math.max(1,Math.abs(xx(v)-xx(0))),Math.max(1,bh-1));});});for(let i=0;i<count;i++){ctx.fillStyle='#334155';ctx.fillText(String(ser[0].categories[i]||i+1).slice(0,8),3,top+i*dy+dy*.6);}return;}
 for(let i=0;i<=4;i++){const value=min+span*i/4,yy=y(value);ctx.strokeStyle='#e2e8f0';ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();ctx.fillStyle='#334155';ctx.fillText(Number(value.toPrecision(4)).toLocaleString(),3,yy+4);}
 const scatter=object.type==='scatter',xs=ser.flatMap(s=>s.xValues||[]).filter(v=>typeof v==='number'&&Number.isFinite(v)),xmin=xs.length?Math.min(...xs):0,xmax=xs.length?Math.max(...xs):n;
 ser.forEach((s,k)=>{
  ctx.fillStyle=s.color||colors[k%colors.length];ctx.strokeStyle=s.color||colors[k%colors.length];ctx.lineWidth=2;let started=false;
  if(object.type!=='bar'&&!scatter)ctx.beginPath();
  s.values.slice(0,n).forEach((v,i)=>{if(typeof v!=='number'||!Number.isFinite(v)){started=false;return;}const x=left+dx*(i+.5),yy=y(v);
   if(object.type==='bar'){const bar=dx*.8/ser.length;ctx.fillRect(x-dx*.4+bar*k,Math.min(y(0),yy),Math.max(1,bar-1),Math.max(1,Math.abs(y(0)-yy)));}
   else if(scatter){const xv=s.xValues[i];if(typeof xv==='number'&&Number.isFinite(xv)){const xx=left+(xv-xmin)/(xmax-xmin||1)*(right-left);ctx.beginPath();ctx.arc(xx,yy,3,0,Math.PI*2);ctx.fill();}}
   else {if(started)ctx.lineTo(x,yy);else{ctx.moveTo(x,yy);started=true;}}
  });
  if(object.type!=='bar'&&!scatter)ctx.stroke();
 });
 if(!scatter)for(let i=0;i<n;i+=Math.max(1,Math.ceil(n/7))){ctx.fillStyle='#334155';ctx.fillText(String(ser[0].categories[i]||i+1).slice(0,12),left+dx*(i+.1),bottom+15);}
 ser.forEach((s,k)=>{const x=left+(k%4)*130,yy=h-20+Math.floor(k/4)*12;ctx.fillStyle=colors[k%colors.length];ctx.fillRect(x,yy-8,8,8);ctx.fillStyle='#334155';ctx.fillText(s.name.slice(0,16),x+12,yy);});
}
function drawObjects(){
 heading.textContent='Workbook objects and summaries';const s=active,w=model.worksheets[s],d=model.details[s];
 for(const object of d.objects){const card=make('section',undefined,'sheet-object');card.append(make('strong',object.title));if(object.kind==='chart'){const c=make('canvas');c.setAttribute('role','img');c.setAttribute('aria-label',object.title+' · cached '+object.type+' chart');card.append(c);chart(c,object);const detail=make('details');detail.append(make('summary','Chart data'));const table=make('table');for(const series of object.series){const tr=make('tr');tr.append(make('th',series.name),make('td',series.values.slice(0,200).map(v=>v??'—').join(', ')));table.append(tr);}detail.append(table);card.append(detail);}
  else if(object.kind==='image'){const img=make('img');img.alt=object.title;img.src=object.src;card.append(img);}
  else if(object.kind==='pivot')card.append(make('p','Saved pivot result: '+object.range+' (not recalculated)'));
  else card.append(make('p','This chart type or source data is not supported in preview.'));
  if(object.position)card.append(button('Go to worksheet location',()=>jump({s,...object.position})));body.append(card);
 }
 const title=make('h3','Create temporary summary');const group=select(cols(s),'0'),cross=select([['-1','None'],...cols(s)],'-1'),value=select(cols(s),String(Math.min(1,w.columns.length-1))),method=select([['sum','Sum'],['count','Count'],['average','Average'],['min','Minimum'],['max','Maximum']]);const result=make('div',undefined,'sheet-summary');
 body.append(title,field('Group by',group),field('Column grouping',cross),field('Values',value),field('Calculation',method),button('Summarize',()=>{
  if(Number(cross.value)>=0){const summary=fit.crossTab(w.data,d.raw,Number(group.value),Number(cross.value),Number(value.value),method.value),table=make('table'),head=make('tr');head.append(make('th','Group'));summary.columns.forEach(v=>head.append(make('th',v)));table.append(head);for(const item of summary.rows){const row=make('tr');row.append(make('th',item.label));item.values.forEach(v=>row.append(make('td',v===null?'—':Number(v.toPrecision(12)).toLocaleString())));table.append(row);}result.replaceChildren(table);if(summary.limited)result.append(make('p','Limited to 50 groups per dimension.'));return;}
  const summary=adv.cachedPivot(w.data,d.raw,Number(group.value),Number(value.value),method.value);
  const table=make('table');const h=make('tr');h.append(make('th','Group'),make('th',method.selectedOptions[0].textContent));table.append(h);for(const item of summary.slice(0,200)){const row=make('tr');row.append(make('td',item.label),make('td',item.value===null?'—':Number(item.value.toPrecision(12)).toLocaleString()));table.append(row);}result.replaceChildren(table);if(summary.length>200)result.append(make('p','First 200 groups shown.'));
 }),result);
}
function drawPrint(){
 heading.textContent='Print layout preview';const d=model.details[active],w=model.worksheets[active],saved=model.names.find(n=>/^(?:_xlnm\.)?print_area$/i.test(n.name)&&n.target.s===active);
 const initial=saved?saved.ref:adv.address(0,0)+':'+adv.address(Math.min(w.data.length-1,199),Math.min(w.columns.length-1,29));
 const range=make('input');range.value=initial;range.maxLength=250;const orientation=select([['portrait','Portrait'],['landscape','Landscape']],d.orientation==='landscape'?'landscape':'portrait'),preview=make('div',undefined,'sheet-print-preview'),status=make('p','','sheet-status');
 const render=()=>{const t=fit.target(range.value,model.details.map(n=>n.name),active);preview.replaceChildren();id('print-output').replaceChildren();if(!t||t.s!==active){status.textContent='Choose a range in the current worksheet.';return;}const r0=Math.min(t.r,t.end.r),r1=Math.min(w.data.length-1,Math.max(t.r,t.end.r)),c0=Math.min(t.c,t.end.c),c1=Math.min(w.columns.length-1,Math.max(t.c,t.end.c));if(r0>r1||c0>c1||r1-r0>=200||c1-c0>=30){status.textContent='Preview up to 200 rows and 30 columns at a time.';return;}
  const table=make('table');for(let r=r0;r<=r1;r++){if(hiddenRows[active].has(r))continue;const tr=make('tr');for(let c=c0;c<=c1;c++){if(hiddenCols[active].has(c))continue;const td=make('td',w.data[r][c]);const style=w.style[adv.address(r,c)];if(style)td.style.cssText=style;tr.append(td);}table.append(tr);}preview.append(table);const print=id('print-output');print.dataset.orientation=orientation.value;if(owner)print.append(make('h2',d.name),table.cloneNode(true));status.textContent='Cell values and basic formatting; merged layout and drawings are not reproduced in print preview.';
 };
 body.append(field('Print range',range),field('Orientation',orientation),button('Update preview',render),status,preview);
 if(owner)body.append(button('Print / Save as PDF',()=>{render();if(id('print-output').childElementCount)window.print();}));
 render();
}
function drawPanel(){if(panel!=='print')id('print-output').replaceChildren();body.replaceChildren();if(panel==='search')drawSearch();else if(panel==='data')drawData();else if(panel==='objects')drawObjects();else if(panel==='navigation')drawNavigation();else if(panel==='print')drawPrint();}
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
 if(message?.type==='ca-sheet-theme'){document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';document.documentElement.style.zoom=String(Math.max(50,Math.min(200,Number(message.zoom)||100))/100);scheduleObjects();return;}
 if(message?.type==='ca-sheet-tool'&&opened&&!busy&&['search','data','objects','navigation','print'].includes(message.tool)){showPanel(message.tool);return;}
 if(opened||message?.type!=='ca-sheet-open'||!(message.buffer instanceof ArrayBuffer))return;
 opened=true;owner=message.owner===true;document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';
 try{if(!window.XLSX||!window.jspreadsheet||!adv||!fit)throw Error('Spreadsheet engine could not load.');
  const parsed=await parseOffThread(message.buffer,message.format);model=window.caSpreadsheetWorkbookOptions(window.XLSX,message.buffer,message.format,parsed);hiddenRows=model.details.map(d=>new Set(d.rowMeta.flatMap((m,i)=>m.hidden?[i]:[])));hiddenCols=model.details.map(d=>new Set(d.colMeta.flatMap((m,i)=>m.hidden?[i]:[])));orders=model.worksheets.map(w=>w.data.map((_,i)=>i));views=orders.map(()=>null);filters=orders.map(()=>[]);sorting=orders.map(()=>null);buildGrid();
 }catch(error){send('ca-sheet-error',{message:error instanceof Error?error.message:'Spreadsheet could not load.'});}
});
document.addEventListener('copy',event=>{if(!owner){event.preventDefault();event.stopImmediatePropagation();}},true);
document.addEventListener('keydown',event=>{if(!owner&&(event.ctrlKey||event.metaKey)&&['c','x','s','p'].includes(event.key.toLowerCase())){event.preventDefault();event.stopImmediatePropagation();}},true);

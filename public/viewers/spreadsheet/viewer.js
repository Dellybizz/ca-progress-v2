// Sandboxed, read-only CA Progress workbook surface. Native CE grid remains the only worksheet renderer.
let opened=false,owner=false,model=null,instances=[],active=0,busy=false,panel='',queryHits=[],hitIndex=-1,selectedColumn=0;
let orders=[],views=[],filters=[],sorting=[],renderVersion=0,observer=null;
const parentOrigin=new URL(document.referrer).origin;
const send=(type,extra={})=>parent.postMessage({type,...extra},parentOrigin);
const id=name=>document.getElementById(name),adv=window.caSheetAdvanced;
const make=(tag,label,cls)=>{const node=document.createElement(tag);if(label!==undefined)node.textContent=label;if(cls)node.className=cls;return node;};
const host=id('grid'),body=id('tool-body'),heading=id('tool-heading'),panelHost=id('tools');
function button(label,action){const b=make('button',label);b.type='button';b.addEventListener('click',action);return b;}
function field(label,control){const row=make('label',undefined,'sheet-field');row.append(make('span',label),control);return row;}
function select(options,selected){const s=make('select');for(const [value,label]of options){const o=make('option',label);o.value=value;s.append(o);}if(selected!==undefined)s.value=selected;return s;}
function cols(sheet){return model.worksheets[sheet].columns.map((_,c)=>[String(c),adv.address(0,c).replace(/1$/,'')]);}
function sourceRow(sheet,row){return orders[sheet]?.[row]??-1;}
function clearSelection(){id('formula-address').textContent='—';id('formula-value').textContent='';}
function freezeRows(instance,sheet){
 const d=model.details[sheet];if(!d.canFreeze||!instance?.table?.isConnected||instance.table.getBoundingClientRect().width===0)return;
 let top=instance.table.tHead?.getBoundingClientRect().height||24;
 for(let r=0;r<d.freezeRows;r++){
  const row=instance.rows?.[r]?.element;if(!row?.isConnected)break;
  for(const cell of row.cells){cell.classList.add('ca-frozen-row');cell.style.top=top+'px';if(!cell.style.backgroundColor)cell.style.backgroundColor=cell.classList.contains('jss_row')?'#f3f3f3':'#ffffff';if(cell.style.left)cell.style.zIndex='5';}
  top+=row.getBoundingClientRect().height||24;
 }
}
function setActive(index){if(!Number.isInteger(index)||index<0||index>=model.worksheets.length)return;active=index;clearSelection();requestAnimationFrame(()=>freezeRows(instances[index],index));if(panel&&panel!=='search')drawPanel();}
function configFor(index){
 const w=model.worksheets[index],order=orders[index],isOriginal=views[index]===null;
 const result=isOriginal?{...w,data:w.data.map(r=>r.slice()),columns:w.columns.map(c=>({...c})),style:{...w.style},rows:Object.fromEntries(Object.entries(w.rows).map(([k,v])=>[k,{...v}])),mergeCells:{...w.mergeCells}}:adv.projected(w,order);
 result.columns=result.columns.map(c=>({...c}));for(const r of Object.values(result.rows))if(typeof r.height==='number')r.height=r.height+'px';return result;
}
function buildGrid(target=0,after){
 const version=++renderVersion;busy=true;if(observer)observer.disconnect();
 if(host.spreadsheet)window.jspreadsheet.destroy(host,true);
 const worksheets=model.worksheets.map((_,i)=>configFor(i));
 instances=window.jspreadsheet(host,{worksheets,tabs:true,toolbar:false,about:false,allowExport:false,autoIncrement:false,parseFormulas:false,parseHTML:false,contextMenu:()=>[],onbeforepaste:()=>false,allowDeleteWorksheet:false,allowRenameWorksheet:false,allowMoveWorksheet:false,
  onopenworksheet:(_,index)=>{if(version===renderVersion)setActive(index);},
  onselection:(instance,x,y)=>{
   const index=instances.indexOf(instance);if(index<0||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0)return;
   const original=sourceRow(index,y);if(original<0)return;
   active=index;selectedColumn=x;const key=adv.address(original,x);id('formula-address').textContent=key;id('formula-value').textContent=model.details[index].formulas[key]??model.worksheets[index].data[original]?.[x]??'';
  },
  onload:()=>{
   if(version!==renderVersion)return;
   if(host.tabs?.options)host.tabs.options.allowCreate=false;
   busy=false;if(target>0)instances[0]?.openWorksheet(target);setActive(target);
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>freezeRows(instances[active],active));observer.observe(host);}
   if(after)after();else send('ca-sheet-ready',{limited:model.limited});
  }});
 if(!instances)throw Error('Spreadsheet grid could not initialize.');
}
function jump(hit){
 if(busy||!hit)return;
 const row=orders[hit.s].indexOf(hit.r);if(row<0){id('tool-status').textContent='Match is hidden by the temporary filter. Reset data tools to reveal it.';return;}
 const instance=instances[hit.s];if(!instance)return;instance.openWorksheet(hit.s);setActive(hit.s);
 requestAnimationFrame(()=>{
  // CE 5.0.4 keeps native row objects even when lazy loading detaches their DOM.
  const cell=instance.getCellFromCoords(hit.c,row);
  if(cell&&!cell.isConnected&&instance.tbody&&instance.rows){const start=Math.max(0,Math.min(row-35,instance.rows.length-100));instance.tbody.replaceChildren(...instance.rows.slice(start,start+100).map(r=>r.element));}
  instance.updateSelectionFromCoords(hit.c,row,hit.c,row);
  cell?.scrollIntoView({block:'nearest',inline:'nearest'});freezeRows(instance,hit.s);
 });
}
function showPanel(kind){panel=panel===kind?'':kind;panelHost.hidden=!panel;if(panel)drawPanel();if(panel==='search')id('sheet-query')?.focus();}
id('tool-close').addEventListener('click',()=>{panel='';panelHost.hidden=true;});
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
function drawData(){
 heading.textContent='Sort and filter';const s=active,w=model.worksheets[s],d=model.details[s];
 if(Object.keys(w.mergeCells).length){body.append(make('p','Sorting and filtering are disabled on merged layouts to preserve accounting statements. Find and summaries remain available.'));return;}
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
  m.slice(0,40).forEach((v,i)=>{if(!(v>0))return;const end=angle+v/total*Math.PI*2;ctx.beginPath();ctx.moveTo(175,130);ctx.arc(175,130,100,angle,end);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();angle=end;});
  if(object.type==='doughnut'){ctx.beginPath();ctx.arc(175,130,50,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();}
  m.slice(0,12).forEach((v,i)=>{ctx.fillStyle=colors[i%colors.length];ctx.fillRect(300,20+i*18,10,10);ctx.fillStyle='#334155';ctx.fillText((ser[0].categories[i]||'Item '+(i+1)).slice(0,22)+' '+(100*(v||0)/total).toFixed(1)+'%',316,30+i*18);});return;
 }
 const all=ser.flatMap(s=>s.values).filter(v=>typeof v==='number'&&Number.isFinite(v));if(!all.length)return;
 const min=Math.min(0,...all),max=Math.max(0,...all),span=max-min||1,n=Math.min(60,Math.max(...ser.map(s=>s.values.length))),left=58,right=w-16,top=12,bottom=h-42,dx=(right-left)/Math.max(1,n),y=v=>bottom-(v-min)/span*(bottom-top);
 for(let i=0;i<=4;i++){const value=min+span*i/4,yy=y(value);ctx.strokeStyle='#e2e8f0';ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();ctx.fillStyle='#334155';ctx.fillText(Number(value.toPrecision(4)).toLocaleString(),3,yy+4);}
 const scatter=object.type==='scatter',xs=ser.flatMap(s=>s.xValues||[]).filter(v=>typeof v==='number'&&Number.isFinite(v)),xmin=xs.length?Math.min(...xs):0,xmax=xs.length?Math.max(...xs):n;
 ser.forEach((s,k)=>{
  ctx.fillStyle=colors[k%colors.length];ctx.strokeStyle=colors[k%colors.length];ctx.lineWidth=2;let started=false;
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
 const title=make('h3','Create temporary summary');const group=select(cols(s),'0'),value=select(cols(s),String(Math.min(1,w.columns.length-1))),method=select([['sum','Sum'],['count','Count'],['average','Average'],['min','Minimum'],['max','Maximum']]);const result=make('div',undefined,'sheet-summary');
 body.append(title,field('Group by',group),field('Values',value),field('Calculation',method),button('Summarize',()=>{
  const summary=adv.cachedPivot(w.data,d.raw,Number(group.value),Number(value.value),method.value);
  const table=make('table');const h=make('tr');h.append(make('th','Group'),make('th',method.selectedOptions[0].textContent));table.append(h);for(const item of summary.slice(0,200)){const row=make('tr');row.append(make('td',item.label),make('td',item.value===null?'—':Number(item.value.toPrecision(12)).toLocaleString()));table.append(row);}result.replaceChildren(table);if(summary.length>200)result.append(make('p','First 200 groups shown.'));
 }),result);
}
function drawPanel(){body.replaceChildren();if(panel==='search')drawSearch();else if(panel==='data')drawData();else if(panel==='objects')drawObjects();}
window.addEventListener('message',event=>{
 if(event.source!==parent||event.origin!==parentOrigin)return;
 const message=event.data;
 if(message?.type==='ca-sheet-theme'){document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';document.documentElement.style.zoom=String(Math.max(50,Math.min(200,Number(message.zoom)||100))/100);return;}
 if(message?.type==='ca-sheet-tool'&&opened&&!busy&&['search','data','objects'].includes(message.tool)){showPanel(message.tool);return;}
 if(opened||message?.type!=='ca-sheet-open'||!(message.buffer instanceof ArrayBuffer))return;
 opened=true;owner=message.owner===true;document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';
 try{if(!window.XLSX||!window.jspreadsheet||!adv)throw Error('Spreadsheet engine could not load.');
  model=window.caSpreadsheetWorkbookOptions(window.XLSX,message.buffer,message.format);orders=model.worksheets.map(w=>w.data.map((_,i)=>i));views=orders.map(()=>null);filters=orders.map(()=>[]);sorting=orders.map(()=>null);buildGrid();
 }catch(error){send('ca-sheet-error',{message:error instanceof Error?error.message:'Spreadsheet could not load.'});}
});
document.addEventListener('copy',event=>{if(!owner){event.preventDefault();event.stopImmediatePropagation();}},true);
document.addEventListener('keydown',event=>{if(!owner&&(event.ctrlKey||event.metaKey)&&['c','x','s','p'].includes(event.key.toLowerCase())){event.preventDefault();event.stopImmediatePropagation();}},true);

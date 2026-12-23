// Read-only table, validation and sparkline metadata from verified workbook parts.
(function(root){
 const list=(n,k)=>Array.from(n?.children||[]).filter(x=>x.localName===k);
 const one=(n,k)=>list(n,k)[0],at=(n,k)=>n?.getAttribute(k)||'';
 const txt=(n,max=512)=>String(n?.textContent||'').slice(0,max);
 const flag=(n,k)=>['1','true'].includes(at(n,k));
 const safeColor=(n,fallback)=>/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(at(n,'rgb'))?'#'+at(n,'rgb').slice(-6):fallback;
 function bounds(ref){
  const t=root.caSheetFidelity.target(ref,['Sheet']);
  return t&&t.r<=t.end.r&&t.c<=t.end.c?{r0:t.r,c0:t.c,r1:t.end.r,c1:t.end.c}:null;
 }
 function contains(b,r,c){return b&&r>=b.r0&&r<=b.r1&&c>=b.c0&&c<=b.c1;}
 function read(book,path,sheet,xmlPart,name){
  const tables=[],validations=[],sparklines={};
  const slash=path.lastIndexOf('/'),relPath=path.slice(0,slash)+'/_rels/'+path.slice(slash+1)+'.rels';
  const relationships=new Map(list(xmlPart(book,relPath),'Relationship').filter(r=>at(r,'TargetMode')!=='External'&&/\/table$/.test(at(r,'Type'))).map(r=>[at(r,'Id'),root.caSheetObjects.resolvePart(path,at(r,'Target'))]));
  for(const part of list(one(sheet,'tableParts'),'tablePart').slice(0,32)){
   const target=relationships.get(at(part,'r:id')||part.getAttributeNS?.('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'));
   if(!target||!/^xl\/tables\/[a-z0-9_.-]+\.xml$/i.test(target))continue;
   const t=xmlPart(book,target),ref=at(t,'ref'),range=bounds(ref);if(!range)continue;
   const style=one(t,'tableStyleInfo'),header=at(t,'headerRowCount')!=='0',totals=Number(at(t,'totalsRowCount'))>0;
   tables.push({name:(at(t,'displayName')||at(t,'name')||'Table').slice(0,120),ref,range,header,totals,filter:!!one(t,'autoFilter'),style:at(style,'name').slice(0,100),rowStripes:flag(style,'showRowStripes'),columnStripes:flag(style,'showColumnStripes'),columns:list(one(t,'tableColumns'),'tableColumn').slice(0,120).map(c=>at(c,'name').slice(0,120))});
  }
  for(const v of list(one(sheet,'dataValidations'),'dataValidation').slice(0,200)){
   const ref=at(v,'sqref').slice(0,4096),ranges=ref.split(/\s+/).slice(0,100).map(bounds).filter(Boolean);if(!ranges.length)continue;
   const type=at(v,'type'),formula1=txt(one(v,'formula1')),formula2=txt(one(v,'formula2'));
   const literal=type==='list'&&/^"[^"]*"$/.test(formula1)?formula1.slice(1,-1).split(',').slice(0,100):null;
   validations.push({ref,ranges,type,operator:at(v,'operator')||'between',formula1,formula2,literal,allowBlank:flag(v,'allowBlank'),promptTitle:at(v,'promptTitle').slice(0,120),prompt:at(v,'prompt').slice(0,512),errorTitle:at(v,'errorTitle').slice(0,120),error:at(v,'error').slice(0,512)});
  }
  const visible=book.SheetNames.filter((_,i)=>!book.Workbook?.Sheets?.[i]?.Hidden),scope=visible.indexOf(name);
  let count=0;
  for(const group of Array.from(sheet.getElementsByTagNameNS?.('http://schemas.microsoft.com/office/spreadsheetml/2009/9/main','sparklineGroup')||[]).slice(0,40)){
   const type=at(group,'type')||'line';if(!['line','column','stacked'].includes(type))continue;
   for(const spark of list(one(group,'sparklines'),'sparkline')){
    if(count>=200)break;
    const ref=txt(one(spark,'sqref'),30),dest=bounds(ref),source=txt(one(spark,'f'),250),t=root.caSheetFidelity.target(source,visible,scope);
    if(!dest||dest.r0!==dest.r1||dest.c0!==dest.c1||dest.r1>=2000||dest.c1>=120||!t||t.r>t.end.r||t.c>t.end.c||t.end.r>=2000||t.end.c>=120||(t.r!==t.end.r&&t.c!==t.end.c))continue;
    const n=(t.end.r-t.r+1)*(t.end.c-t.c+1);if(n>200)continue;
    const data=book.Sheets[visible[t.s]],values=[];for(let r=t.r;r<=t.end.r;r++)for(let c=t.c;c<=t.end.c;c++){const v=data?.[root.caSheetAdvanced.address(r,c)]?.v;values.push(typeof v==='number'&&Number.isFinite(v)?v:null);}
    if(!values.some(v=>v!==null))continue;
    const key=root.caSheetAdvanced.address(dest.r0,dest.c0);sparklines[key]={type,source,values,color:safeColor(one(group,'colorSeries'),'#176b49'),negative:safeColor(one(group,'colorNegative'),'#b91c1c'),high:flag(group,'high'),low:flag(group,'low'),markers:flag(group,'markers'),axis:flag(group,'displayXAxis'),empty:at(group,'displayEmptyCellsAs')||'gap'};count++;
   }
  }
  return {tables,validations,sparklines};
 }
 // Canvas uses cached numeric values only; the resulting local raster does not execute content.
 function draw(canvas,s){
  canvas.width=240;canvas.height=48;const ctx=canvas.getContext('2d');if(!ctx)return;
  const vals=s.values.map(v=>v===null&&s.empty==='zero'?0:v),nums=vals.filter(v=>v!==null);
  if(!nums.length)return;
  const low=Math.min(...nums),high=Math.max(...nums),min=s.type==='stacked'?-1:s.type==='column'||s.axis?Math.min(0,low):low,max=s.type==='stacked'?1:s.type==='column'||s.axis?Math.max(0,high):high;
  const magnitude=Math.max(1,Math.abs(max),Math.abs(min));const y=v=>max===min?24:44-(v/magnitude-min/magnitude)/(max/magnitude-min/magnitude)*40,x=i=>vals.length===1?120:5+i*230/(vals.length-1);
  if(s.axis&&min<=0&&max>=0){ctx.strokeStyle='#94a3b8';ctx.beginPath();ctx.moveTo(0,y(0));ctx.lineTo(240,y(0));ctx.stroke();}
  ctx.strokeStyle=s.color;ctx.lineWidth=2;
  if(s.type==='line'){ctx.beginPath();let started=false;vals.forEach((v,i)=>{if(v===null){if(s.empty!=='span')started=false;return;}if(started)ctx.lineTo(x(i),y(v));else ctx.moveTo(x(i),y(v));started=true;});ctx.stroke();vals.forEach((v,i)=>{if(v===null||!(s.markers||(s.high&&v===high)||(s.low&&v===low)||nums.length===1))return;ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(x(i),y(v),3,0,Math.PI*2);ctx.fill();});}
  else {const step=240/vals.length;vals.forEach((v,i)=>{if(v===null)return;const value=s.type==='stacked'?Math.sign(v):v,base=y(0),end=y(value);ctx.fillStyle=v<0?s.negative:s.color;ctx.fillRect(i*step+step*.15,Math.min(base,end),step*.7,Math.max(1,Math.abs(base-end)));});}
 }
 function extents(tables,sparklines,rows,cols){
  let limited=false;
  for(const t of tables){rows=Math.max(rows,t.range.r1+1);cols=Math.max(cols,t.range.c1+1);}
  for(const a of Object.keys(sparklines)){const p=root.caSheetAdvanced.parseAddress(a);if(p){rows=Math.max(rows,p.r+1);cols=Math.max(cols,p.c+1);}}
  if(rows>2000||cols>120)limited=true;return {rows:Math.min(rows,2000),cols:Math.min(cols,120),limited};
 }
 function tableStyles(tables,styles,rows,cols){
  // Preserve explicit cell formatting and use a restrained fallback for saved table styles.
  let budget=120000;
  for(const t of tables){if(!/^TableStyle(?:Light|Medium|Dark)\d+$/.test(t.style))continue;
   for(let r=t.range.r0;r<=Math.min(rows-1,t.range.r1);r++)for(let c=t.range.c0;c<=Math.min(cols-1,t.range.c1);c++){
    if(--budget<0)return;
    const key=root.caSheetAdvanced.address(r,c),existing=styles[key]||'';if(/background(?:-color|-image)?:/.test(existing))continue;
    const header=t.header&&r===t.range.r0,total=t.totals&&r===t.range.r1;
    const band=(t.rowStripes&&(r-t.range.r0-(t.header?1:0))%2===0)||(t.columnStripes&&(c-t.range.c0)%2===0);
    const fill=header?'background-color:#dce9e2;font-weight:bold':total?'background-color:#e9f0ec;font-weight:bold':band?'background-color:#f0f7f3':'';
    if(fill)styles[key]=[existing,fill].filter(Boolean).join(';');
   }
  }
 }
 function viewport(width,height,zoom){const scale=Math.max(.5,Math.min(2,Number(zoom)||1));return {scale,width:Math.max(1,width)/scale,height:Math.max(1,height)/scale};}
 root.caSheetMetadata={read,contains,draw,viewport,extents,tableStyles};
})(typeof window==='undefined'?globalThis:window);

// Workbook drawing/pivot metadata. Only same-package relationships and raster images.
(function(root){
 const list=(n,k)=>Array.from(n?.children||[]).filter(x=>x.localName===k);
 const one=(n,k)=>list(n,k)[0];
 const at=(n,k)=>n?.getAttribute(k)||'';
 const descendants=(n,k)=>Array.from(n?.getElementsByTagNameNS('*',k)||[]);
 const rid=(n,k='id')=>at(n,'r:'+k)||n?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships',k)||'';
 function resolvePart(base,target){
  if(!target||/[\\\\:%?#]/.test(target))return '';
  const parts=target.startsWith('/')?[]:base.split('/').slice(0,-1);
  for(const item of target.split('/')){if(!item||item==='.')continue;if(item==='..'){if(!parts.length)return '';parts.pop();}else if(/^[A-Za-z0-9_.-]+$/.test(item))parts.push(item);else return '';}
  const path=parts.join('/');return path.startsWith('xl/')?path:'';
 }
 function rels(book,part,xmlPart){
  const slash=part.lastIndexOf('/'),path=part.slice(0,slash)+'/_rels/'+part.slice(slash+1)+'.rels';
  return new Map(list(xmlPart(book,path),'Relationship').filter(r=>at(r,'TargetMode')!=='External').map(r=>[at(r,'Id'),{path:resolvePart(part,at(r,'Target')),type:at(r,'Type').split('/').pop()}]));
 }
 function raster(bytes){
  if(!bytes||bytes.length<10||bytes.length>4*1024*1024)return null;
  const b=bytes instanceof Uint8Array?bytes:Uint8Array.from(bytes);const view=new DataView(b.buffer,b.byteOffset,b.byteLength);let mime='',w=0,h=0;
  if(b.length>=24&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)){mime='image/png';w=view.getUint32(16);h=view.getUint32(20);}
  else if(b[0]===71&&b[1]===73&&b[2]===70){mime='image/gif';w=view.getUint16(6,true);h=view.getUint16(8,true);}
  else if(b[0]===255&&b[1]===216){mime='image/jpeg';let p=2;while(p+4<b.length){if(b[p++]!==255)break;while(b[p]===255)p++;const marker=b[p++];if(marker===0xda||marker===0xd9)break;if(p+2>b.length)break;const n=view.getUint16(p);if(n<2||p+n>b.length)break;if([0xc0,0xc1,0xc2,0xc3].includes(marker)&&n>=7){h=view.getUint16(p+3);w=view.getUint16(p+5);break;}p+=n;}}
  if(!mime||!w||!h||w>6000||h>6000||w*h>16000000)return null;
  let binary='';for(let i=0;i<b.length;i+=16384)binary+=String.fromCharCode(...b.subarray(i,i+16384));return {src:'data:'+mime+';base64,'+btoa(binary),width:w,height:h};
 }
 function dataPoints(n,numeric){
  const pts=descendants(n,'pt'),out=[];for(const pt of pts.slice(0,200)){const idx=Number(at(pt,'idx')),v=one(pt,'v')?.textContent??'';if(Number.isInteger(idx)&&idx>=0&&idx<200){const num=Number(v);out[idx]=numeric?(v.trim()&&Number.isFinite(num)?num:null):v.slice(0,120);}}return out;
 }
 const chartTypes={barChart:'bar',lineChart:'line',pieChart:'pie',doughnutChart:'doughnut',areaChart:'area',scatterChart:'scatter',bubbleChart:'bubble',radarChart:'radar',stockChart:'stock'};
 const rgb=n=>{const v=at(descendants(n,'srgbClr')[0],'val');return /^[0-9a-f]{6}$/i.test(v)?'#'+v:'';};
 // Read a single internal A1 range; no formulas, external references or hidden-sheet lookups.
 function rangePoints(book,expression,numeric){
  if(!book||!expression||expression.length>250)return [];
  const names=book.SheetNames.filter((_,i)=>!book.Workbook?.Sheets?.[i]?.Hidden),t=root.caSheetFidelity?.target(expression,names);
  if(!t||t.r>t.end.r||t.c>t.end.c||t.end.r>=2000||t.end.c>=120)return [];
  const rows=t.end.r-t.r+1,cols=t.end.c-t.c+1;if(rows*cols>200)return [];
  const sheet=book.Sheets[names[t.s]],out=[];if(!sheet)return out;
  for(let r=t.r;r<=t.end.r;r++)for(let c=t.c;c<=t.end.c;c++){const cell=sheet[root.caSheetAdvanced.address(r,c)];out.push(numeric?(typeof cell?.v==='number'&&Number.isFinite(cell.v)?cell.v:null):String(cell?.w??cell?.v??'').slice(0,120));}
  return out;
 }
 function readChart(node,book){
  const plot=descendants(node,'plotArea')[0];if(!plot)return null;
  const charts=Array.from(plot.children||[]).filter(x=>chartTypes[x.localName]).slice(0,4);if(!charts.length)return null;
  const points=(n,numeric)=>{const cache=dataPoints(n,numeric);return cache.some(v=>v!==null&&v!==undefined&&v!=='')?cache:rangePoints(book,descendants(n,'f')[0]?.textContent,numeric);};
  const valueIds=new Set(list(plot,'valAx').map(ax=>at(one(ax,'axId'),'val')));
  const series=charts.flatMap(chart=>list(chart,'ser').slice(0,12).map((ser,i)=>({
   axisId:list(chart,'axId').map(a=>at(a,'val')).filter(id=>valueIds.has(id)).at(-1)||'',type:chartTypes[chart.localName],grouping:at(one(chart,'grouping'),'val'),horizontal:at(one(chart,'barDir'),'val')==='bar',
   name:(descendants(one(ser,'tx'),'v')[0]?.textContent||points(one(ser,'tx'),false)[0]||'Series '+(i+1)).slice(0,120),
   categories:points(one(ser,'cat')||one(ser,'xVal'),false),values:points(one(ser,'val')||one(ser,'yVal'),true),
   xValues:points(one(ser,'xVal'),true),sizes:points(one(ser,'bubbleSize'),true),color:rgb(one(ser,'spPr')),
   pointColors:Object.fromEntries(list(ser,'dPt').slice(0,200).map(pt=>[Number(at(one(pt,'idx'),'val')),rgb(one(pt,'spPr'))]).filter(([i,c])=>Number.isInteger(i)&&i>=0&&i<200&&c))
  }))).slice(0,12);
  if(!series.some(s=>s.values.some(v=>typeof v==='number')))return null;
  const title=descendants(descendants(node,'title')[0],'t').map(t=>t.textContent).join(' ').slice(0,160)||'Workbook chart',chart=charts[0];
  const axes=list(plot,'valAx').map(ax=>{const scaling=one(ax,'scaling'),low=at(one(scaling,'min'),'val'),high=at(one(scaling,'max'),'val');const unit=Number(at(one(ax,'majorUnit'),'val'));return {id:at(one(ax,'axId'),'val'),position:at(one(ax,'axPos'),'val'),title:descendants(one(ax,'title'),'t').map(t=>t.textContent).join(' ').slice(0,100),format:at(one(ax,'numFmt'),'formatCode').slice(0,80),majorUnit:unit>0&&Number.isFinite(unit)?unit:null,min:low&&Number.isFinite(Number(low))?Number(low):null,max:high&&Number.isFinite(Number(high))?Number(high):null};});
  return {kind:'chart',title,type:charts.length>1?'combo':chartTypes[chart.localName],horizontal:at(one(chart,'barDir'),'val')==='bar',grouping:at(one(chart,'grouping'),'val'),legend:!!descendants(node,'legend')[0],holeSize:Math.max(10,Math.min(90,Number(at(one(chart,'holeSize'),'val'))||50)),axes,series};
 }
 function drawingBounds(objects,rows,cols){
  for(const o of objects){const g=o.geometry;if(!g?.from)continue;const r=g.to?.r??g.from.r+Math.ceil((g.height+g.from.dy)/20),c=g.to?.c??g.from.c+Math.ceil((g.width+g.from.dx)/64);rows=Math.max(rows,r+1);cols=Math.max(cols,c+1);}
  return {rows:Math.min(2000,rows),cols:Math.min(120,cols),limited:rows>2000||cols>120};
 }
 function anchorGeometry(anchor){
  const point=n=>{const r=Number(one(n,'row')?.textContent),c=Number(one(n,'col')?.textContent),dy=Number(one(n,'rowOff')?.textContent||0)/9525,dx=Number(one(n,'colOff')?.textContent||0)/9525;return n&&Number.isInteger(r)&&r>=0&&r<2000&&Number.isInteger(c)&&c>=0&&c<120&&Number.isFinite(dx)&&Number.isFinite(dy)?{r,c,dx:Math.max(0,Math.min(1000,dx)),dy:Math.max(0,Math.min(1000,dy))}:null;};
  const from=point(one(anchor,'from')),to=point(one(anchor,'to')),ext=one(anchor,'ext'),w=Number(at(ext,'cx'))/9525,h=Number(at(ext,'cy'))/9525;
  return from?{from,to,width:w>0&&Number.isFinite(w)?Math.min(1600,w):0,height:h>0&&Number.isFinite(h)?Math.min(1200,h):0}:null;
 }
 function getObjects(book,path,sheet,xmlPart){
  const relationships=rels(book,path,xmlPart),objects=[];let imageBytes=0;
  for(const drawing of list(sheet,'drawing')){
   const ref=relationships.get(rid(drawing));if(ref?.type!=='drawing'||!ref.path)continue;const doc=xmlPart(book,ref.path),dr=rels(book,ref.path,xmlPart);
   for(const anchor of Array.from(doc?.children||[]).slice(0,40)){
    if(objects.length>=24)break;
    const geometry=anchorGeometry(anchor),position=geometry?.from||null;
    const chart=descendants(anchor,'chart')[0],chartRef=dr.get(rid(chart));if(chartRef?.type==='chart'&&chartRef.path){const value=readChart(xmlPart(book,chartRef.path),book);if(value)objects.push({...value,position,geometry});else objects.push({kind:'unsupported',title:'Chart without supported cached series',position});continue;}
    const shape=descendants(anchor,'sp')[0];if(shape){const props=one(shape,'spPr'),type=at(one(props,'prstGeom'),'prst');if(['rect','roundRect','ellipse','line','triangle','diamond'].includes(type)){objects.push({kind:'shape',title:at(descendants(shape,'cNvPr')[0],'name').slice(0,120)||'Workbook shape',position,geometry,type,fill:rgb(one(props,'solidFill'))||'transparent',stroke:rgb(one(props,'ln'))||'#64748b',text:descendants(shape,'t').map(n=>n.textContent).join(' ').slice(0,120)});}continue;}
    const pic=descendants(anchor,'pic')[0],embed=descendants(pic,'blip')[0],image=dr.get(rid(embed,'embed'));
    if(image?.type==='image'&&image.path){const bytes=book.files?.[image.path]?.content;if(!bytes||imageBytes+bytes.length>8*1024*1024)continue;const value=raster(bytes);if(value){imageBytes+=bytes.length;objects.push({kind:'image',title:at(descendants(pic,'cNvPr')[0],'name').slice(0,120)||'Workbook image',position,geometry,...value});}}
   }
  }
  // A PivotTable's last calculated cells already live in the normal worksheet.
  for(const p of list(one(sheet,'pivotTableParts'),'pivotTablePart').slice(0,24)){
   const ref=relationships.get(rid(p));if(ref?.type!=='pivotTable'||!ref.path)continue;const pt=xmlPart(book,ref.path);if(pt){const a=root.caSheetAdvanced.parseAddress(at(one(pt,'location'),'ref').split(':')[0]);objects.push({kind:'pivot',title:at(pt,'name').slice(0,120)||'Pivot table',range:at(one(pt,'location'),'ref').slice(0,60),position:a});}
  }
  return objects;
 }
 root.caSheetObjects={resolvePart,raster,readChart,getObjects,anchorGeometry,rangePoints,drawingBounds};
})(typeof window==='undefined'?globalThis:window);

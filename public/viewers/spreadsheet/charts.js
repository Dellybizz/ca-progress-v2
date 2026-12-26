// Chart.js native controllers from the Odoo spreadsheet stack; cached workbook data only.
(function(root){
 const palette=['#19805b','#2563eb','#e49b27','#d44d61','#7656c7','#1ba4b2','#8b6b4e','#64748b'];
 const finite=v=>typeof v==='number'&&Number.isFinite(v),color=(s,i)=>/^#[0-9a-f]{6}$/i.test(s.color)?s.color:palette[i%palette.length];
 const type=(o,s)=>s.type||o.type;
 function chartLayout(o){
  const series=o.series.slice(0,12),n=Math.min(200,Math.max(0,...series.map(s=>s.values.length))),numeric=['scatter','bubble','stock'].includes(o.type);
  const primary=numeric?(o.axes?.find(a=>a.position==='l'||a.position==='r')||o.axes?.[o.type==='stock'?0:1]):(o.axes?.find(a=>a.position==='l'||a.position==='b')||o.axes?.[0]),secondary=o.type==='combo'||['bar','line','area'].includes(o.type)?o.axes?.find(a=>a.id&&a.id!==primary?.id&&series.some(s=>s.axisId===a.id)):null;
  const axisIndex=s=>secondary&&s.axisId===secondary.id?1:0;
  const states=[0,1].map(()=>({pos:Array(n).fill(0),neg:Array(n).fill(0),totPos:Array(n).fill(0),totNeg:Array(n).fill(0),domains:[]}));
  const stack=s=>['stacked','percentStacked'].includes(s.grouping||o.grouping)&&['bar','line','area'].includes(type(o,s));
  // Independent axes and chart types must not share stacking baselines.
  const groups=new Map(),groupKey=s=>axisIndex(s)+':'+type(o,s)+':'+(s.grouping||o.grouping);
  for(const s of series){if(!stack(s))continue;const key=groupKey(s);if(!groups.has(key))groups.set(key,{pos:Array(n).fill(0),neg:Array(n).fill(0),totPos:Array(n).fill(0),totNeg:Array(n).fill(0)});const g=groups.get(key);s.values.slice(0,n).forEach((v,i)=>{if(finite(v)){if(v>=0)g.totPos[i]+=v;else g.totNeg[i]+=-v;}});}
  const segments=series.map(s=>Array.from({length:n},(_,i)=>{const v=s.values[i],domain=states[axisIndex(s)].domains;if(!finite(v))return null;if(!stack(s)){domain.push(v);return {from:0,to:v};}const g=groups.get(groupKey(s)),percent=(s.grouping||o.grouping)==='percentStacked',axis=axisIndex(s)?secondary:primary,value=percent?(v>=0?v/(g.totPos[i]||1):v/(g.totNeg[i]||1))*(axis?.format?.includes('%')?1:100):v,a=value>=0?g.pos:g.neg,from=a[i];a[i]+=value;domain.push(from,a[i]);return {from,to:a[i]};}));
  const scales=[primary,secondary].map((axis,i)=>{const d=states[i].domains;let min=Math.min(0,...d),max=Math.max(0,...d);if(numeric&&d.length){min=Math.min(...d);max=Math.max(...d);}if(finite(axis?.min))min=axis.min;if(finite(axis?.max))max=axis.max;if(max<=min)max=min+1;return {min,max,axis};});
  return {series,n,segments,min:scales[0].min,max:scales[0].max,scales,seriesAxes:series.map(axisIndex),secondary:!!secondary};
 }
 function axisTicks(scale){const {min,max,axis}=scale,unit=axis?.majorUnit;if(finite(unit)&&unit>0&&(max-min)/unit<=20){const ticks=[];for(let v=Math.ceil(min/unit)*unit;v<=max+unit*1e-7&&ticks.length<21;v+=unit)ticks.push(v);if(ticks.length)return ticks;}return Array.from({length:5},(_,i)=>min+(max-min)*i/4);}
 function axisFormat(value,axis){const f=axis?.format||'';if(f.includes('%'))return (value*100).toLocaleString(undefined,{maximumFractionDigits:2})+'%';return Number(value.toPrecision(4)).toLocaleString();}
 // Convert bounded OOXML cache metadata to native Chart.js dataset configuration.
 // Chart.js owns layout, ticks, legends, scales, stacking, axes and the actual drawing.
 function nativeConfig(o){
  const layout=chartLayout(o),{series,n,segments,scales,seriesAxes,secondary}=layout;
  const horizontal=o.type==='bar'&&o.horizontal,radial=['pie','doughnut','radar'].includes(o.type),numeric=['scatter','bubble'].includes(o.type);
  const kind=s=>type(o,s)==='area'?'line':type(o,s);
  const primary=o.type==='combo'?kind(series[0]||{}):o.type==='area'?'line':o.type;
  const labels=Array.from({length:n},(_,i)=>String(series[0]?.categories?.[i]??i+1));
  const scaleConfig=(saved,position,stacked,grid=true,range=null)=>({
   type:'linear',position,stacked,beginAtZero:!numeric,
   ...(finite(saved?.min)?{min:saved.min}:{}),...(finite(saved?.max)?{max:saved.max}:{}),
   title:{display:!!saved?.title,text:saved?.title||''},grid:{drawOnChartArea:grid},
   ticks:{maxTicksLimit:12,...(finite(saved?.majorUnit)&&saved.majorUnit>0&&range&&Number.isFinite((range.max-range.min)/saved.majorUnit)&&(range.max-range.min)/saved.majorUnit<=20?{stepSize:saved.majorUnit}:{}),callback:value=>axisFormat(Number(value),saved)}
  });
  const isStacked=s=>['stacked','percentStacked'].includes(s.grouping||o.grouping)&&['bar','line','area'].includes(type(o,s));
  const anyStack=series.some(isStacked);
  const valueId=horizontal?'x':'y',categoryId=horizontal?'y':'x',secondId=valueId+'2';
  const datasets=series.map((s,k)=>{
   const normalized=(s.grouping||o.grouping)==='percentStacked'&&isStacked(s),points=Array.from({length:n},(_,i)=>finite(s.values[i])?(normalized?segments[k][i].to-segments[k][i].from:s.values[i]):null);
   const c=color(s,k),t=kind(s),pointColors=points.map((_,i)=>s.pointColors?.[i]||(['pie','doughnut'].includes(o.type)?palette[i%palette.length]:c));
   const maxSize=Math.max(1,...(s.sizes||[]).filter(finite));
   const data=['scatter','bubble'].includes(t)?points.flatMap((y,i)=>finite(y)&&finite(s.xValues?.[i])?[{x:s.xValues[i],y,...(t==='bubble'?{r:Math.max(2,Math.sqrt(Math.max(0,s.sizes?.[i]||0)/maxSize)*18)}:{})}]:[]):points;
   const d={type:t,label:s.name||'Series '+(k+1),data,borderColor:c,backgroundColor:['bar','pie','doughnut'].includes(t)?pointColors:type(o,s)==='area'?c+'59':c,borderWidth:t==='bar'?0:2,spanGaps:false,fill:type(o,s)==='area'?(isStacked(s)?'stack':'origin'):false,pointRadius:t==='line'?2:3};
   if(!radial&&!numeric){d[valueId+'AxisID']=seriesAxes[k]?secondId:valueId;d[categoryId+'AxisID']=categoryId;d.stack=isStacked(s)?kind(s)+':'+(s.grouping||o.grouping)+':'+seriesAxes[k]:'series-'+k;}
   return d;
  });
  const options={responsive:false,animation:false,events:[],devicePixelRatio:Math.min(2,root.devicePixelRatio||1),font:{family:'system-ui'},color:'#334155',
   indexAxis:horizontal?'y':'x',plugins:{title:{display:true,text:String(o.title||'Workbook chart').slice(0,160),color:'#334155'},legend:{display:o.legend!==false,position:'bottom',labels:{boxWidth:10,color:'#334155'}},tooltip:{enabled:false}}};
  if(o.type==='doughnut')options.cutout=String(o.holeSize||50)+'%';
  if(o.type==='radar')options.scales={r:{beginAtZero:false,...(finite(scales[0].axis?.min)?{min:scales[0].axis.min}:{}),...(finite(scales[0].axis?.max)?{max:scales[0].axis.max}:{})}};
  else if(numeric){const xAxis=o.axes?.find(a=>a.position==='b'||a.position==='t')||o.axes?.[0];options.scales={x:scaleConfig(xAxis,'bottom',false),y:scaleConfig(scales[0].axis,'left',false,true,scales[0])};}
  else if(!radial){options.scales={[categoryId]:{type:'category',stacked:anyStack},[valueId]:scaleConfig(scales[0].axis,horizontal?'bottom':'left',anyStack,true,scales[0])};if(secondary)options.scales[secondId]=scaleConfig(scales[1].axis,horizontal?'top':'right',anyStack,false,scales[1]);}
  return {type:primary,data:{labels,datasets},options,plugins:[{id:'caWorkbookPaper',beforeDraw(chart){const ctx=chart.ctx;ctx.save();ctx.fillStyle='#fff';ctx.fillRect(0,0,chart.width,chart.height);ctx.restore();}}]};
 }
 // Native Chart.js does not include OHLC/stock. Preserve the small existing
 // cached-data stock projection rather than adding another entire chart engine.
 function renderStock(canvas,o){
  const w=Math.max(280,Math.min(900,canvas.clientWidth||580)),h=Math.max(180,Math.min(700,canvas.clientHeight||300)),dpr=Math.min(2,root.devicePixelRatio||1);
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  const ctx=canvas.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
  const {series,n,min,max,scales}=chartLayout(o);if(series.length<3||!n)return;
  const high=series[series.length-3],low=series[series.length-2],close=series[series.length-1],open=series.length>=4?series[series.length-4]:null;
  const l=52,r=w-15,t=32,b=h-30,step=(r-l)/n,y=v=>b-(v-min)/(max-min)*(b-t);
  const line=(x,y,a,b,color,width=1)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();};
  ctx.fillStyle='#334155';ctx.font='bold 13px system-ui';ctx.fillText(o.title.slice(0,100),12,19,w-24);ctx.font='11px system-ui';
  for(const v of axisTicks(scales[0])){const p=y(v);line(l,p,r,p,'#e2e8f0');ctx.fillText(axisFormat(v,scales[0].axis),3,p+4,47);}
  ctx.save();ctx.beginPath();ctx.rect(l,t,r-l,b-t);ctx.clip();
  for(let i=0;i<n;i++){const a=high.values[i],z=low.values[i],c=close.values[i],op=open?.values[i];if(![a,z,c].every(finite))continue;const ink=c>=(op??c)?'#19805b':'#d44d61',p=l+step*(i+.5);line(p,y(a),p,y(z),ink,2);if(finite(op)){ctx.fillStyle=ink;ctx.fillRect(p-step*.18,Math.min(y(op),y(c)),step*.36,Math.max(1,Math.abs(y(op)-y(c))));}else line(p,y(c),p+step*.22,y(c),ink,2);}ctx.restore();
  ctx.fillStyle='#334155';for(let i=0;i<n;i+=Math.max(1,Math.ceil(n/Math.max(1,(r-l)/60))))ctx.fillText(String(high.categories?.[i]??i+1).slice(0,14),l+step*(i+.15),b+14,Math.max(25,step*.95));
 }
 function render(canvas,o){
  if(o.type==='stock'||o.series.some(s=>s.type==='stock')){renderStock(canvas,o);return;}
  const w=Math.max(280,Math.min(900,canvas.clientWidth||580)),h=Math.max(180,Math.min(700,canvas.clientHeight||300));
  if(!root.Chart){canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d');if(ctx){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#334155';ctx.font='13px system-ui';ctx.fillText('Chart preview could not load; cached data remains available.',12,24,w-24);}return;}
  const scratch=canvas.ownerDocument.createElement('canvas');scratch.width=w;scratch.height=h;
  const chart=new root.Chart(scratch,nativeConfig(o));
  try{canvas.width=scratch.width;canvas.height=scratch.height;canvas.getContext('2d')?.drawImage(scratch,0,0);}finally{chart.destroy();}
 }
 function shape(canvas,o){const w=canvas.clientWidth||240,h=canvas.clientHeight||120;canvas.width=w*2;canvas.height=h*2;const c=canvas.getContext('2d');if(!c)return;c.scale(2,2);c.fillStyle=o.fill;c.strokeStyle=o.stroke;c.lineWidth=2;c.beginPath();if(o.type==='ellipse')c.ellipse(w/2,h/2,w/2-2,h/2-2,0,0,Math.PI*2);else if(o.type==='roundRect'&&c.roundRect)c.roundRect(2,2,w-4,h-4,10);else if(o.type==='triangle'){c.moveTo(w/2,2);c.lineTo(w-2,h-2);c.lineTo(2,h-2);c.closePath();}else if(o.type==='diamond'){c.moveTo(w/2,2);c.lineTo(w-2,h/2);c.lineTo(w/2,h-2);c.lineTo(2,h/2);c.closePath();}else if(o.type==='line'){c.moveTo(2,2);c.lineTo(w-2,h-2);}else c.rect(2,2,w-4,h-4);if(o.type!=='line')c.fill();c.stroke();if(o.text){c.fillStyle='#1f2937';c.font='13px system-ui';c.textAlign='center';c.fillText(o.text,w/2,h/2,w-8);}}
 root.caSheetCharts={chartLayout,axisTicks,axisFormat,nativeConfig,render,shape};
})(typeof window==='undefined'?globalThis:window);


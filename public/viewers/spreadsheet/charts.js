// Independent cached-data renderer. No workbook execution, network, or second grid.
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
 function render(canvas,o){
  const cssW=Math.max(280,Math.min(900,canvas.clientWidth||580)),cssH=Math.max(180,Math.min(700,canvas.clientHeight||300)),dpr=Math.min(2,root.devicePixelRatio||1);
  canvas.width=Math.round(cssW*dpr);canvas.height=Math.round(cssH*dpr);const ctx=canvas.getContext('2d');if(!ctx)return;
  ctx.scale(dpr,dpr);const w=cssW,h=cssH,{series:ser,n,segments,min,max,scales,seriesAxes,secondary}=chartLayout(o);const ink='#334155';ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle=ink;ctx.font='bold 13px system-ui';ctx.fillText(o.title.slice(0,100),12,19,w-24);ctx.font='11px system-ui';
  const line=(x,y,a,b,c='#e2e8f0',width=1)=>{ctx.strokeStyle=c;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();};
  const dot=(x,y,r,c)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();};
  const fmt=v=>Number(v.toPrecision(4)).toLocaleString();
  const legend=o.legend!==false,legendRows=legend?Math.ceil(ser.length/Math.max(1,Math.floor((w-20)/110))):0;
  const l=52,r=w-(secondary?54:15),t=32,b=h-28-legendRows*15,ph=Math.max(30,b-t),pw=Math.max(30,r-l);
  if(!n)return;
  if(['pie','doughnut'].includes(o.type)){
   const values=ser[0]?.values||[],total=values.reduce((a,v)=>a+(finite(v)&&v>0?v:0),0),cx=w*.28,cy=(t+h-10)/2,rad=Math.max(18,Math.min(w*.24,(h-t-20)/2));if(!total)return;
   let a=-Math.PI/2;values.forEach((v,i)=>{if(!(v>0))return;const end=a+v/total*Math.PI*2;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,rad,a,end);ctx.closePath();ctx.fillStyle=ser[0].pointColors?.[i]||palette[i%palette.length];ctx.fill();a=end;});
   if(o.type==='doughnut')dot(cx,cy,rad*(o.holeSize||50)/100,'#fff');
   if(legend)values.slice(0,Math.max(1,Math.floor((h-38)/17))).forEach((v,i)=>{ctx.fillStyle=ser[0].pointColors?.[i]||palette[i%palette.length];ctx.fillRect(w*.57,32+i*17,9,9);ctx.fillStyle=ink;ctx.fillText(String(ser[0].categories[i]||i+1)+' '+((v||0)*100/total).toFixed(1)+'%',w*.57+13,41+i*17,w*.41-15);});return;
  }
  if(o.type==='radar'){
   const cx=w/2,cy=t+ph/2,rad=Math.max(15,Math.min(pw,ph)/2-20),range=max-min||1,point=(i,v)=>{const a=-Math.PI/2+i/n*Math.PI*2;return [cx+Math.cos(a)*rad*v,cy+Math.sin(a)*rad*v];};
   for(let j=1;j<=4;j++)for(let i=0;i<n;i++){const a=point(i,j/4),z=point((i+1)%n,j/4);line(...a,...z);}
   for(let i=0;i<n;i++){const a=point(i,1),z=point(i,1.13);line(cx,cy,...a);ctx.fillStyle=ink;ctx.fillText(String(ser[0].categories[i]||i+1).slice(0,12),z[0]-15,z[1],70);}
   ser.forEach((s,k)=>{ctx.strokeStyle=color(s,k);ctx.lineWidth=2;ctx.beginPath();let start=true;s.values.slice(0,n).forEach((v,i)=>{if(!finite(v))return;const a=point(i,(v-min)/range);if(start){ctx.moveTo(...a);start=false;}else ctx.lineTo(...a);});ctx.closePath();ctx.stroke();});
  }else{
   const y=v=>b-(v-min)/(max-min)*ph,x=v=>l+(v-min)/(max-min)*pw,step=pw/n,category=i=>l+step*(i+.5);
   const numeric=o.type==='scatter'||o.type==='bubble',xs=ser.flatMap(s=>s.xValues||[]).filter(finite),xAxis=numeric?(o.axes?.find(a=>a.position==='b'||a.position==='t')||o.axes?.[0]):null,xmin=finite(xAxis?.min)?xAxis.min:xs.length?Math.min(...xs):0,xmax=finite(xAxis?.max)?xAxis.max:xs.length?Math.max(...xs):n,xx=v=>l+(v-xmin)/(xmax-xmin||1)*pw;
   const horizontal=o.type==='bar'&&o.horizontal;for(const v of axisTicks(scales[0])){ctx.fillStyle=ink;if(horizontal){const p=x(v);line(p,t,p,b);ctx.fillText(axisFormat(v,scales[0].axis),p-12,b+14,50);}else{const p=y(v);line(l,p,r,p);ctx.fillText(axisFormat(v,scales[0].axis),3,p+4,47);}}
   if(secondary){const sc=scales[1];if(horizontal){line(l,t,r,t,'#94a3b8');for(const v of axisTicks(sc)){const p=l+(v-sc.min)/(sc.max-sc.min)*pw;ctx.fillText(axisFormat(v,sc.axis),p-12,t-4,50);}}else{line(r,t,r,b,'#94a3b8');for(const v of axisTicks(sc)){const p=b-(v-sc.min)/(sc.max-sc.min)*ph;line(r,p,r+4,p,'#94a3b8');ctx.fillText(axisFormat(v,sc.axis),r+6,p+4,46);}}}
   ctx.save();ctx.beginPath();ctx.rect(l,t,pw,ph);ctx.clip();
   if(o.type==='stock'&&ser.length>=3){const high=ser[ser.length-3],low=ser[ser.length-2],close=ser[ser.length-1],open=ser.length>=4?ser[ser.length-4]:null;
    for(let i=0;i<n;i++){const a=high.values[i],z=low.values[i],c=close.values[i],op=open?.values[i];if(![a,z,c].every(finite))continue;const ink=c>=(op??c)?'#19805b':'#d44d61',p=category(i);line(p,y(a),p,y(z),ink,2);if(finite(op)){ctx.fillStyle=ink;ctx.fillRect(p-step*.18,Math.min(y(op),y(c)),step*.36,Math.max(1,Math.abs(y(op)-y(c))));}else line(p,y(c),p+step*.22,y(c),ink,2);}
   }else ser.forEach((s,k)=>{const sc=scales[seriesAxes[k]],y=v=>b-(v-sc.min)/(sc.max-sc.min)*ph,x=v=>l+(v-sc.min)/(sc.max-sc.min)*pw,kind=type(o,s),c=color(s,k),stacked=['stacked','percentStacked'].includes(s.grouping||o.grouping),group=ser.filter(q=>type(o,q)==='bar'&&!['stacked','percentStacked'].includes(q.grouping||o.grouping)),barIndex=group.indexOf(s),values=segments[k];ctx.fillStyle=c;ctx.strokeStyle=c;
    if(kind==='bar'){values.forEach((v,i)=>{if(!v)return;const slot=(horizontal?ph:pw)/n,bw=slot*.78/(stacked?1:Math.max(group.length,1)),p=(horizontal?t:l)+slot*(i+.11)+(stacked?0:Math.max(0,barIndex)*bw);if(horizontal)ctx.fillRect(Math.min(x(v.from),x(v.to)),p,Math.max(1,Math.abs(x(v.to)-x(v.from))),Math.max(1,bw-1));else ctx.fillRect(p,Math.min(y(v.from),y(v.to)),Math.max(1,bw-1),Math.max(1,Math.abs(y(v.to)-y(v.from))));});}
    else if(['scatter','bubble'].includes(kind)){const maxSize=Math.max(1,...(s.sizes||[]).filter(finite));s.values.slice(0,n).forEach((v,i)=>{const xv=s.xValues?.[i],size=s.sizes?.[i];if(finite(v)&&finite(xv))dot(xx(xv),y(v),kind==='bubble'&&finite(size)?Math.max(2,Math.sqrt(Math.max(0,size)/maxSize)*Math.min(25,pw/12)):3,c);});}
    else{const runs=[];let run=[];values.forEach((v,i)=>{if(v)run.push({i,...v});else if(run.length){runs.push(run);run=[];}});if(run.length)runs.push(run);for(const a of runs){ctx.beginPath();a.forEach((v,j)=>{const p=category(v.i),q=y(v.to);if(j)ctx.lineTo(p,q);else ctx.moveTo(p,q);});if(kind==='area'){for(const v of [...a].reverse())ctx.lineTo(category(v.i),y(v.from));ctx.closePath();ctx.globalAlpha=.35;ctx.fill();ctx.globalAlpha=1;}ctx.strokeStyle=c;ctx.lineWidth=2;ctx.stroke();}}
   });ctx.restore();
   ctx.fillStyle=ink;if(numeric){for(let i=0;i<=4;i++){const v=xmin+(xmax-xmin)*i/4;ctx.fillText(fmt(v),xx(v)-12,b+14,50);}}else for(let i=0;i<n;i+=Math.max(1,Math.ceil(n/(horizontal?Math.max(1,ph/16):Math.max(1,pw/60))))){const label=String(ser[0].categories[i]||i+1).slice(0,14);if(horizontal)ctx.fillText(label,3,t+ph/n*(i+.6),47);else ctx.fillText(label,category(i)-step*.35,b+14,Math.max(25,step*.95));}
  }
  if(legend){const per=Math.max(1,Math.floor((w-20)/110));ser.forEach((s,k)=>{const x=10+k%per*110,y=h-legendRows*15+Math.floor(k/per)*15;ctx.fillStyle=color(s,k);ctx.fillRect(x,y,9,9);ctx.fillStyle=ink;ctx.fillText(s.name.slice(0,24),x+13,y+9,95);});}
 }
 function shape(canvas,o){const w=canvas.clientWidth||240,h=canvas.clientHeight||120;canvas.width=w*2;canvas.height=h*2;const c=canvas.getContext('2d');if(!c)return;c.scale(2,2);c.fillStyle=o.fill;c.strokeStyle=o.stroke;c.lineWidth=2;c.beginPath();if(o.type==='ellipse')c.ellipse(w/2,h/2,w/2-2,h/2-2,0,0,Math.PI*2);else if(o.type==='roundRect'&&c.roundRect)c.roundRect(2,2,w-4,h-4,10);else if(o.type==='triangle'){c.moveTo(w/2,2);c.lineTo(w-2,h-2);c.lineTo(2,h-2);c.closePath();}else if(o.type==='diamond'){c.moveTo(w/2,2);c.lineTo(w-2,h/2);c.lineTo(w/2,h-2);c.lineTo(2,h/2);c.closePath();}else if(o.type==='line'){c.moveTo(2,2);c.lineTo(w-2,h-2);}else c.rect(2,2,w-4,h-4);if(o.type!=='line')c.fill();c.stroke();if(o.text){c.fillStyle='#1f2937';c.font='13px system-ui';c.textAlign='center';c.fillText(o.text,w/2,h/2,w-8);}}
 root.caSheetCharts={chartLayout,axisTicks,axisFormat,render,shape};
})(typeof window==='undefined'?globalThis:window);

// Original CA Progress read-only workbook utilities. No formula evaluation or external requests.
(function(root){
 const text=v=>String(v??'');
 const colName=c=>{let n=c+1,s='';while(n>0){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}return s;};
 const address=(r,c)=>colName(c)+(r+1);
 const parseAddress=value=>{const m=/^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(value);if(!m)return null;let c=0;for(const x of m[1].toUpperCase())c=c*26+x.charCodeAt(0)-64;return {r:Number(m[2])-1,c:c-1};};
 function range(value,rows,cols){const [a,b]=text(value).split(':').map(parseAddress);if(!a)return null;const e=b||a;const r0=Math.max(0,Math.min(a.r,e.r)),c0=Math.max(0,Math.min(a.c,e.c)),r1=Math.min(rows-1,Math.max(a.r,e.r)),c1=Math.min(cols-1,Math.max(a.c,e.c));return r0<=r1&&c0<=c1?{r0,c0,r1,c1}:null;}
 function find(worksheets,details,query,scope=-1,limit=10000){
  const needle=text(query).trim().toLocaleLowerCase();if(!needle)return [];
  const hits=[];for(let s=0;s<worksheets.length;s++){if(scope>=0&&scope!==s)continue;const data=worksheets[s].data;
   for(let r=0;r<data.length;r++)for(let c=0;c<data[r].length;c++){const a=address(r,c),value=text(data[r][c]),formula=details[s]?.formulas?.[a]||'';if(value.toLocaleLowerCase().includes(needle)||formula.toLocaleLowerCase().includes(needle)){hits.push({s,r,c,address:a,value});if(hits.length>=limit)return hits;}}
  }return hits;
 }
 function selectRows(data,raw,{filters=[],sort=null,keep=1}={}){
  const rows=Array.from({length:data.length},(_,i)=>i),head=rows.slice(0,Math.max(0,Math.min(keep,rows.length))),tail=rows.slice(head.length);
  const filterMatch=(r,f)=>{const v=text(data[r]?.[f.column]),needle=text(f.value);switch(f.op){case 'eq':return v.toLocaleLowerCase()===needle.toLocaleLowerCase();case 'starts':return v.toLocaleLowerCase().startsWith(needle.toLocaleLowerCase());case 'blank':return !v.trim();case 'nonblank':return !!v.trim();case 'gte':case 'lte':{const n=raw[r]?.[f.column];return typeof n==='number'&&needle.trim()!==''&&Number.isFinite(Number(needle))&&(f.op==='gte'?n>=Number(needle):n<=Number(needle));}default:return v.toLocaleLowerCase().includes(needle.toLocaleLowerCase());}};
  const visible=tail.filter(r=>filters.every(f=>filterMatch(r,f)));
  if(sort){const c=sort.column,d=sort.direction==='desc'?-1:1;visible.sort((a,b)=>{const x=raw[a]?.[c],y=raw[b]?.[c],sx=text(data[a]?.[c]),sy=text(data[b]?.[c]);if(!sx||!sy)return sx? -1:sy?1:a-b;const diff=typeof x==='number'&&typeof y==='number'?x-y:sx.localeCompare(sy,undefined,{numeric:true,sensitivity:'base'});return diff*d||a-b;});}
  return [...head,...visible];
 }
 function tableScope(worksheet,table){
  const b=table.range,start=b.r0+(table.header?1:0),end=b.r1-(table.totals?1:0);
  if(start>end||b.r0<0||b.c0<0||b.r1>=worksheet.data.length||b.c1>=worksheet.columns.length)return null;
  // A read-only full-row projection can safely sort isolated tables only.
  // Merges or nonempty neighboring cells in the table body require a true cell-range editor.
  for(const [addr,span] of Object.entries(worksheet.mergeCells||{})){const p=parseAddress(addr);if(p&&p.r<=end&&p.r+span[1]-1>=start)return null;}
  for(let r=start;r<=end;r++)if(worksheet.data[r].some((v,c)=>(c<b.c0||c>b.c1)&&text(v)!==''))return null;
  return {start,end,c0:b.c0,c1:b.c1};
 }
 function tableOrder(data,raw,scope,filters=[],sort=null){
  const {start,end,c0,c1}=scope,isColumn=c=>Number.isInteger(c)&&c>=c0&&c<=c1;
  const rows=selectRows(data.slice(start,end+1),raw.slice(start,end+1),{keep:0,filters:filters.filter(f=>isColumn(f.column)),sort:sort&&isColumn(sort.column)?sort:null});
  return [...Array.from({length:start},(_,i)=>i),...rows.map(r=>r+start),...Array.from({length:data.length-end-1},(_,i)=>end+1+i)];
 }
 function projected(worksheet,order){
  const style={},rows={};const data=order.map((source,r)=>{if(worksheet.rows[source])rows[r]={...worksheet.rows[source]};for(let c=0;c<worksheet.columns.length;c++){const rule=worksheet.style[address(source,c)];if(rule)style[address(r,c)]=rule;}return worksheet.data[source].slice();});
  // A filtered sheet with zero data rows still needs one empty display row.
  const positions=new Map(order.map((source,r)=>[source,r])),mergeCells={};
  for(const [key,span] of Object.entries(worksheet.mergeCells||{})){const p=parseAddress(key),r=p&&positions.get(p.r);if(r===undefined||r===null)continue;let contiguous=true;for(let i=1;i<span[1];i++)if(positions.get(p.r+i)!==r+i){contiguous=false;break;}if(contiguous)mergeCells[address(r,p.c)]=span.slice();}
  return {...worksheet,data:data.length?data:[Array(worksheet.columns.length).fill('')],rows,style,mergeCells};
 }
 function summarySource(data,raw,range,header=true,columns=[]){
  if(!range||!data.length)return null;const r0=Math.min(range.r,range.end.r),r1=Math.max(range.r,range.end.r),c0=Math.min(range.c,range.end.c),c1=Math.max(range.c,range.end.c);
  if(r0<0||r1>=data.length||c0<0||c1>=data[0].length||columns.some(c=>!Number.isInteger(c)||c<c0||c>c1))return null;
  const first=r0+(header?1:0);if(first>r1)return null;return {data:data.slice(first,r1+1),raw:raw.slice(first,r1+1)};
 }
 function cachedPivot(data,raw,groupColumn,valueColumn,method='sum',start=1){
  const groups=new Map();for(let r=start;r<data.length;r++){const key=text(data[r]?.[groupColumn])||'(Blank)',v=raw[r]?.[valueColumn];let acc=groups.get(key);if(!acc){acc={label:key,count:0,numericCount:0,sum:0,min:Infinity,max:-Infinity};groups.set(key,acc);}if(v!==undefined&&v!==null&&v!=='')acc.count++;if(typeof v==='number'&&Number.isFinite(v)){acc.numericCount++;acc.sum+=v;acc.min=Math.min(acc.min,v);acc.max=Math.max(acc.max,v);}}
  return [...groups.values()].map(g=>({label:g.label,value:method==='count'?g.count:method==='average'?g.numericCount?g.sum/g.numericCount:null:method==='min'?g.numericCount?g.min:null:method==='max'?g.numericCount?g.max:null:g.sum}));
 }
 function literal(value){const s=text(value).trim();if(/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(s)&&Number.isFinite(Number(s)))return Number(s);if(/^"(?:[^"]|"")*"$/.test(s))return s.slice(1,-1).replace(/""/g,'"');return undefined;}
 function condition(rule,value,values){
  const n=literal(rule.formulas?.[0]),m=literal(rule.formulas?.[1]);
  if(rule.type==='cellIs'){if(n===undefined||typeof n!==typeof value)return false;switch(rule.operator){case 'equal':return value===n;case 'notEqual':return value!==n;case 'greaterThan':return value>n;case 'greaterThanOrEqual':return value>=n;case 'lessThan':return value<n;case 'lessThanOrEqual':return value<=n;case 'between':return typeof m===typeof value&&value>=n&&value<=m;case 'notBetween':return typeof m===typeof value&&(value<n||value>m);default:return false;}}
  const v=text(value).toLocaleLowerCase(),q=text(rule.text).toLocaleLowerCase();
  switch(rule.type){case 'containsText':return !!q&&v.includes(q);case 'notContainsText':return !!q&&!v.includes(q);case 'beginsWith':return !!q&&v.startsWith(q);case 'endsWith':return !!q&&v.endsWith(q);case 'containsBlanks':return !v.trim();case 'notContainsBlanks':return !!v.trim();case 'duplicateValues':return !!v&&values.counts.get(v)>1;case 'uniqueValues':return !!v&&values.counts.get(v)===1;case 'aboveAverage':return typeof value==='number'&&values.count>0&&(rule.aboveAverage===false?value<values.average:value>values.average);case 'top10':return typeof value==='number'&&values.count>0&&(rule.bottom?value<=values.threshold:value>=values.threshold);default:return false;}
 }
 function gradient(low,high,p){if(!Number.isFinite(p)||!/^#[\da-f]{6}$/i.test(low)||!/^#[\da-f]{6}$/i.test(high))return '';p=Math.max(0,Math.min(1,p));return '#'+[1,3,5].map(i=>Math.round(parseInt(low.slice(i,i+2),16)*(1-p)+parseInt(high.slice(i,i+2),16)*p).toString(16).padStart(2,'0')).join('');}
 function conditionalStyles(raw,rules,maxWork=300000){
  const rows=raw.length,cols=raw[0]?.length||0,styles={},icons={},stopped=new Set(),seen=new Map();let work=0,expressions=0,limited=false;
  const sorted=rules.slice().sort((a,b)=>a.priority-b.priority);
  for(const rule of sorted){const area=rule.ranges.map(v=>range(v,rows,cols)).filter(Boolean),cells=[],keys=new Set();
   collect:for(const a of area)for(let r=a.r0;r<=a.r1;r++)for(let c=a.c0;c<=a.c1;c++){if(++work>maxWork){limited=true;break collect;}const key=address(r,c);if(!keys.has(key)){keys.add(key);cells.push({r,c,key,value:raw[r]?.[c]});}}if(limited)break;if(!cells.length)continue;
   const numbers=cells.map(c=>c.value).filter(v=>typeof v==='number'&&Number.isFinite(v)).sort((a,b)=>a-b),counts=new Map();for(const c of cells){const v=text(c.value).toLocaleLowerCase();counts.set(v,(counts.get(v)||0)+1);}
   const rank=Math.max(1,Math.min(numbers.length,rule.percent?Math.ceil(numbers.length*(rule.rank||10)/100):rule.rank||10));const stats={counts,count:numbers.length,average:numbers.length?numbers.reduce((a,b)=>a+b,0)/numbers.length:0,threshold:rule.bottom?numbers[rank-1]:numbers[numbers.length-rank]};
   for(const c of cells){if(stopped.has(c.key))continue;let style='';if(rule.type==='expression'&&root.caSheetFidelity){if(++expressions>30000){limited=true;break;}const a=area.find(a=>c.r>=a.r0&&c.r<=a.r1&&c.c>=a.c0&&c.c<=a.c1);if(a&&root.caSheetFidelity.truth(root.caSheetFidelity.evaluate(rule.formulas?.[0],raw,c,{r:a.r0,c:a.c0})))style=rule.style||'';}else if(rule.type==='dataBar'&&typeof c.value==='number'&&numbers.length&&root.caSheetFidelity){style=root.caSheetFidelity.bar(c.value,numbers,rule);}else if(rule.type==='iconSet'&&typeof c.value==='number'&&numbers.length&&root.caSheetFidelity){const mark=root.caSheetFidelity.icon(c.value,numbers,rule);if(mark&&!icons[c.key])icons[c.key]=mark;if(mark&&rule.stop)stopped.add(c.key);}else if(rule.type==='colorScale'&&typeof c.value==='number'&&numbers.length&&rule.colors?.length>=2){
     const limits=(rule.thresholds||[]).map((t,i)=>{if(t.type==='num')return Number(t.val);if(t.type==='percent')return numbers[0]+(numbers.at(-1)-numbers[0])*Number(t.val)/100;if(t.type==='percentile')return numbers[Math.max(0,Math.min(numbers.length-1,Math.round((numbers.length-1)*Number(t.val)/100)))];return i===0?numbers[0]:numbers.at(-1);});
     const lo=limits[0]??numbers[0],hi=limits.at(-1)??numbers.at(-1),middle=limits[1];let color=rule.colors.length===3&&Number.isFinite(middle)?c.value<=middle?gradient(rule.colors[0],rule.colors[1],(c.value-lo)/(middle-lo||1)):gradient(rule.colors[1],rule.colors[2],(c.value-middle)/(hi-middle||1)):gradient(rule.colors[0],rule.colors.at(-1),(c.value-lo)/(hi-lo||1));if(color)style='background-color:'+color;
    }else if(condition(rule,c.value,stats))style=rule.style||'';
    if(style){const previous=seen.get(c.key)||new Set();const accepted=style.split(';').filter(part=>{const key=part.split(':')[0];if(!key||previous.has(key))return false;previous.add(key);return true;});seen.set(c.key,previous);if(accepted.length)styles[c.key]=[styles[c.key],...accepted].filter(Boolean).join(';');if(rule.stop)stopped.add(c.key);}
   }
  }return {styles,icons,limited};
 }
 root.caSheetAdvanced={address,parseAddress,range,find,selectRows,tableScope,tableOrder,projected,summarySource,cachedPivot,conditionalStyles};
})(typeof window==='undefined'?globalThis:window);

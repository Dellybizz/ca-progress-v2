// Independent bounded read-only presentation helpers. No workbook formula engine.
(function(root){
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const str=v=>String(v??'');
 const truth=v=>typeof v==='number'?v!==0:typeof v==='boolean'?v:false;
 // Restricted expression evaluation: cached cell references, arithmetic/comparison,
 // boolean AND/OR/NOT, ISBLANK, ISNUMBER. Never calls arbitrary code or external data.
 function evaluate(expression,raw,cell,origin){
  const src=str(expression).replace(/^=/,'');if(!src||src.length>256)return undefined;
  const tokens=[];let p=0;const re=/\s*(?:(\$?[A-Z]{1,3}\$?[1-9]\d{0,6})(?![A-Z0-9_.])|(\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?|("(?:[^"]|"")*")|([A-Z]+)|(<[=>]?|>=?|=|[+*/(),%-]))/iy;
  while(p<src.length){if(!src.slice(p).trim())break;re.lastIndex=p;const m=re.exec(src);if(!m||tokens.length>=80)return undefined;tokens.push(m[0].trim());p=re.lastIndex;}
  let i=0,depth=0;const peek=()=>tokens[i],take=()=>tokens[i++],need=x=>{if(take()!==x)throw Error('invalid');};
  const reference=t=>{const m=/^(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,6})$/i.exec(t);if(!m)return undefined;let c=0;for(const ch of m[2].toUpperCase())c=c*26+ch.charCodeAt(0)-64;const r=Number(m[4])-1+(m[3]?0:cell.r-origin.r);c=c-1+(m[1]?0:cell.c-origin.c);if(r<0||c<0||r>=raw.length||c>=(raw[r]?.length||0))throw Error('reference');return raw[r][c];};
  function factor(){if(++depth>16)throw Error('depth');let v;const t=take();if(!t)throw Error('empty');
   if(t==='('){v=compare();need(')');}
   else if(t==='+'||t==='-'){const a=factor();if(typeof a!=='number')throw Error('number');v=t==='-'?-a:a;}
   else if(/^"/.test(t))v=t.slice(1,-1).replace(/""/g,'"');
   else if(/^\d|^\.\d/.test(t))v=Number(t);
   else if(/^(TRUE|FALSE)$/i.test(t))v=t.toUpperCase()==='TRUE';
   else if(/^\$?[A-Z]{1,3}\$?\d+$/i.test(t))v=reference(t);
   else {const name=t.toUpperCase();if(!['AND','OR','NOT','ISBLANK','ISNUMBER'].includes(name))throw Error('function');need('(');const args=[compare()];while(peek()===','){take();args.push(compare());}need(')');if(['NOT','ISBLANK','ISNUMBER'].includes(name)&&args.length!==1)throw Error('arity');v=name==='AND'?args.every(truth):name==='OR'?args.some(truth):name==='NOT'?!truth(args[0]):name==='ISBLANK'?args[0]===''||args[0]==null:typeof args[0]==='number';}
   if(peek()==='%'){take();if(typeof v!=='number')throw Error('percent');v/=100;}depth--;return v;}
  function mul(){let a=factor();while(['*','/'].includes(peek())){const op=take(),b=factor();if(typeof a!=='number'||typeof b!=='number'||op==='/'&&b===0)throw Error('numeric');a=op==='*'?a*b:a/b;}return a;}
  function add(){let a=mul();while(['+','-'].includes(peek())){const op=take(),b=mul();if(typeof a!=='number'||typeof b!=='number')throw Error('numeric');a=op==='+'?a+b:a-b;}return a;}
  function compare(){let a=add();const op=peek();if(!['=','<>','<','>','<=','>='].includes(op))return a;take();let b=add();if(typeof a==='string'&&typeof b==='string'){a=a.toUpperCase();b=b.toUpperCase();}if(typeof a!==typeof b)throw Error('type');return op==='='?a===b:op==='<>'?a!==b:op==='<'?a<b:op==='>'?a>b:op==='<='?a<=b:a>=b;}
  try{const v=compare();return i===tokens.length&&(typeof v!=='number'||Number.isFinite(v))?v:undefined;}catch{return undefined;}
 }
 function threshold(t,values,fallback){
  if(!t)return fallback;const n=Number(t.val),lo=values[0],hi=values.at(-1);
  if(t.type==='min')return lo;if(t.type==='max')return hi;
  if(!Number.isFinite(n))return undefined;
  if(t.type==='num')return n;if(t.type==='percent')return lo+(hi-lo)*clamp(n,0,100)/100;
  if(t.type==='percentile'){const p=(values.length-1)*clamp(n,0,100)/100,k=Math.floor(p);return values[k]+(values[Math.ceil(p)]-values[k])*(p-k);}
 }
 function bar(value,values,rule){
  const lo=threshold(rule.thresholds?.[0],values,values[0]),hi=threshold(rule.thresholds?.[1],values,values.at(-1)),color=rule.colors?.[0];
  if(!Number.isFinite(lo)||!Number.isFinite(hi)||hi<lo||!/^#[0-9a-f]{6}$/i.test(color))return '';
  const min=Math.min(0,lo),max=Math.max(0,hi),span=max-min||1,zero=clamp(-min/span,0,1),end=clamp((value-min)/span,0,1),a=(Math.min(zero,end)*100).toFixed(2),b=(Math.max(zero,end)*100).toFixed(2);
  const ink=value<0?'#c45353':color;
  return 'background-image:linear-gradient(to right,transparent '+a+'%, '+ink+'66 '+a+'%, '+ink+'66 '+b+'%,transparent '+b+'%)';
 }
 const sets={'3Arrows':['↓','→','↑'],'3ArrowsGray':['↓','→','↑'],'3TrafficLights1':['🔴','🟡','🟢'],'3TrafficLights2':['🔴','🟡','🟢'],'3Symbols':['✕','!','✓'],'3Symbols2':['✕','!','✓'],'3Signs':['◆','▲','●'],'4Arrows':['↓','↘','↗','↑'],'4ArrowsGray':['↓','↘','↗','↑'],'5Arrows':['↓','↘','→','↗','↑'],'5ArrowsGray':['↓','↘','→','↗','↑'],'5Rating':['▁','▂','▃','▄','▅'],'4Rating':['▁','▂','▃','▄']};
 function icon(value,values,rule){const set=sets[rule.iconSet||'3TrafficLights1'];if(!set||rule.thresholds?.length!==set.length)return '';let rank=0;for(let i=1;i<set.length;i++){const t=threshold(rule.thresholds[i],values);if(t===undefined)return '';if(rule.thresholds[i].gte===false?value>t:value>=t)rank=i;}return set[rule.reverse?set.length-1-rank:rank];}
 function groups(levels){const out=[];let max=0;for(const n of levels)max=Math.max(max,Math.min(7,Number(n)||0));for(let l=1;l<=max;l++){let start=-1;for(let i=0;i<=levels.length;i++){if((levels[i]||0)>=l){if(start<0)start=i;}else if(start>=0){out.push({start,end:i-1,level:l});start=-1;}}}return out.slice(0,100);}
 function target(ref,names,scope=0){const match=/^(?:('(?:[^']|'')+'|[^!'\[\]]+)!)?(\$?[A-Z]{1,3}\$?[1-9]\d{0,6})(?::(\$?[A-Z]{1,3}\$?[1-9]\d{0,6}))?$/i.exec(str(ref).replace(/^#/,'').trim());if(!match)return null;const sheet=match[1]?match[1].replace(/^'|'$/g,'').replace(/''/g,"'"):names[scope];const s=names.indexOf(sheet);const a=root.caSheetAdvanced.parseAddress(match[2]),b=root.caSheetAdvanced.parseAddress(match[3]||match[2]);return s>=0&&a&&b?{s,...a,end:b}:null;}
 function statistics(raw,order,x,y,x2,y2){let count=0,numeric=0,sum=0,min=Infinity,max=-Infinity;for(let r=Math.min(y,y2);r<=Math.max(y,y2);r++)for(let c=Math.min(x,x2);c<=Math.max(x,x2);c++){const v=raw[order[r]]?.[c];if(v!==undefined&&v!==null&&v!=='')count++;if(typeof v==='number'&&Number.isFinite(v)){numeric++;sum+=v;min=Math.min(min,v);max=Math.max(max,v);}}return {count,numeric,sum,average:numeric?sum/numeric:null,min:numeric?min:null,max:numeric?max:null};}
 function crossTab(data,raw,rowColumn,colColumn,valueColumn,method='sum',start=1){
  const rows=new Map(),cols=new Map();let limited=false;const add=(m,key)=>{if(!m.has(key)){if(m.size>=50){limited=true;return false;}m.set(key,m.size);}return true;};
  const values=new Map();for(let r=start;r<data.length;r++){const a=str(data[r]?.[rowColumn])||'(Blank)',b=str(data[r]?.[colColumn])||'(Blank)';if(!add(rows,a)||!add(cols,b))continue;const key=rows.get(a)*50+cols.get(b),v=raw[r]?.[valueColumn],entry=values.get(key)||{count:0,n:0,sum:0,min:Infinity,max:-Infinity};if(v!==undefined&&v!==null&&v!=='')entry.count++;if(typeof v==='number'&&Number.isFinite(v)){entry.n++;entry.sum+=v;entry.min=Math.min(entry.min,v);entry.max=Math.max(entry.max,v);}values.set(key,entry);}
  const value=e=>!e?null:method==='count'?e.count:!e.n?null:method==='average'?e.sum/e.n:method==='min'?e.min:method==='max'?e.max:e.sum;
  return {columns:[...cols.keys()],rows:[...rows.keys()].map((label,i)=>({label,values:[...cols.keys()].map((_,j)=>value(values.get(i*50+j)))})),limited};
 }
 root.caSheetFidelity={evaluate,truth,bar,icon,groups,target,statistics,crossTab};
})(typeof window==='undefined'?globalThis:window);

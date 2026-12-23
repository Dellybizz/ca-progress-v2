// Build a print projection from original coordinates, clipped to the selected range.
// Hidden dimensions are omitted without displacing merged anchors.
(function(root){
 function plan(w,range,hiddenRows=new Set(),hiddenCols=new Set()){
  const rows=[],cols=[];for(let r=range.r0;r<=range.r1;r++)if(!hiddenRows.has(r))rows.push(r);
  for(let c=range.c0;c<=range.c1;c++)if(!hiddenCols.has(c))cols.push(c);
  const merged=new Map(),covered=new Set(),addr=root.caSheetAdvanced.address;
  for(const [key,[width,height]] of Object.entries(w.mergeCells||{})){
   const origin=root.caSheetAdvanced.parseAddress(key);if(!origin)continue;
   const rs=rows.filter(r=>r>=origin.r&&r<origin.r+height),cs=cols.filter(c=>c>=origin.c&&c<origin.c+width);if(!rs.length||!cs.length)continue;
   const first=addr(rs[0],cs[0]);merged.set(first,{r:origin.r,c:origin.c,rowSpan:rs.length,colSpan:cs.length});
   for(const r of rs)for(const c of cs){const k=addr(r,c);if(k!==first)covered.add(k);}
  }
  return {columns:cols,rows:rows.map(r=>({r,cells:cols.flatMap(c=>{const k=addr(r,c);if(covered.has(k))return [];return [{r,c,source:merged.get(k)||{r,c,rowSpan:1,colSpan:1}}];})}))};
 }
 const papers={1:[215.9,279.4],5:[215.9,355.6],8:[297,420],9:[210,297],11:[148,210]};
 const px=mm=>mm*96/25.4;
 function paginate(w,range,hiddenRows=new Set(),hiddenCols=new Set(),options={}){
  const dims=papers[options.paper]||papers[9],landscape=options.orientation==='landscape',m=options.margins||{};
  const width=px(dims[landscape?1:0]),height=px(dims[landscape?0:1]);
  const margins=Object.fromEntries(['top','right','bottom','left'].map(k=>[k,px(Math.max(0,Math.min(50,Number.isFinite(m[k])?m[k]:10)))]));
  const innerWidth=width-margins.left-margins.right,innerHeight=height-margins.top-margins.bottom;
  const rowSize=r=>hiddenRows.has(r)?0:Math.max(1,w.rows?.[r]?.height||24),colSize=c=>hiddenCols.has(c)?0:Math.max(1,w.columns[c]?.width||64);
  const sum=(start,end,size)=>{let total=0;for(let i=start;i<=end;i++)total+=size(i);return total;};
  const totalWidth=sum(range.c0,range.c1,colSize),totalHeight=sum(range.r0,range.r1,rowSize);
  let scale=Math.min(4,Math.max(.1,(options.scale||100)/100));
  if(options.fitWidth>0||options.fitHeight>0){scale=Math.min(4,options.fitWidth>0?innerWidth*options.fitWidth/(totalWidth||1):Infinity,options.fitHeight>0?innerHeight*options.fitHeight/(totalHeight||1):Infinity);}
  if(!totalWidth||!totalHeight)return {width,height,margins,scale,pages:[]};
  function split(start,end,size,capacity,manual){
   const breaks=new Set(manual||[]),groups=[];let first=start,used=0;
   for(let i=start;i<=end;i++){const n=size(i);if(!n)continue;if(used&&(breaks.has(i)||used+n>capacity+.001)){groups.push([first,i-1]);first=i;used=0;}used+=n;}
   if(used)groups.push([first,end]);return groups;
  }
  const rows=split(range.r0,range.r1,rowSize,innerHeight/scale,options.rowBreaks),cols=split(range.c0,range.c1,colSize,innerWidth/scale,options.colBreaks);
  if(rows.length*cols.length>100)return {width,height,margins,scale,pages:[],limited:true};
  const pages=[];
  const add=(rr,cc)=>{const [r0,r1]=rr,[c0,c1]=cc;const pageRange={r0,r1,c0,c1};const left=sum(0,c0-1,colSize),top=sum(0,r0-1,rowSize),contentWidth=sum(c0,c1,colSize),contentHeight=sum(r0,r1,rowSize);
   const drawings=[];for(const [index,o] of (options.objects||[]).entries()){const g=o.geometry,a=g?.from;if(!a||!['chart','shape','image'].includes(o.kind)||hiddenRows.has(a.r)||hiddenCols.has(a.c))continue;
    const x=sum(0,a.c-1,colSize)+a.dx,y=sum(0,a.r-1,rowSize)+a.dy;
    const dw=g.to?sum(a.c,g.to.c-1,colSize)+g.to.dx-a.dx:g.width,dh=g.to?sum(a.r,g.to.r-1,rowSize)+g.to.dy-a.dy:g.height;
    if(dw>0&&dh>0&&x<left+contentWidth&&x+dw>left&&y<top+contentHeight&&y+dh>top)drawings.push({index,x:x-left,y:y-top,width:dw,height:dh});
   }
   pages.push({range:pageRange,layout:plan(w,pageRange,hiddenRows,hiddenCols),contentWidth,contentHeight,drawings});
  };
  if(options.order==='overThenDown'){for(const rr of rows)for(const cc of cols)add(rr,cc);}else for(const cc of cols)for(const rr of rows)add(rr,cc);
  return {width,height,margins,scale,pages};
 }
 root.caSheetPrint={plan,paginate,papers};
})(typeof window==='undefined'?globalThis:window);

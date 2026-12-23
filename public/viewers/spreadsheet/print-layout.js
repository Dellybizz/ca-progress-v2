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
 root.caSheetPrint={plan};
})(typeof window==='undefined'?globalThis:window);

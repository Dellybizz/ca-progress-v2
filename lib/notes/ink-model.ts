import {getStroke} from 'perfect-freehand';

/** Bounded vector protocol shared by the editor, server, reader and PDF output. */
export type InkPoint=[number,number,number];
export type InkStroke={id:string;tool:'pen'|'highlighter'|'line'|'arrow'|'rectangle'|'ellipse';color:string;width:number;points:InkPoint[];groupId?:string;binding?:[string,string];brush?:InkBrush;cuts?:InkCut[]};
type InkCut=[number,number,number,number,number,number?];
const MAX_INK_CUTS=8192, MAX_INK_STROKES=4000, MAX_INK_CUT_REFERENCES=250_000;
let nextMask=0;
export type InkBrush={pressure:number;smoothing:number;streamline:number;taper:number;tip?:'round'|'polyline'|'chisel'|'graphite';angle?:number;opacity?:number};
export const INK_BRUSHES={
 pen:{name:'Pen',width:3,options:{pressure:.55,smoothing:.55,streamline:.25,taper:0}},
 pencil:{name:'Graphite pencil',width:3,options:{pressure:.35,smoothing:.25,streamline:.12,taper:2,tip:'graphite',opacity:.85}},
 technical:{name:'Technical pen',width:2,options:{pressure:0,smoothing:0,streamline:0,taper:0,tip:'polyline'}},
 chisel:{name:'Chisel pen',width:8,options:{pressure:.55,smoothing:.55,streamline:.25,taper:0,tip:'chisel',angle:35}},
 fineliner:{name:'Fineliner',width:2,options:{pressure:0,smoothing:.65,streamline:.35,taper:0}},
 'brush-pen':{name:'Brush pen',width:8,options:{pressure:.85,smoothing:.65,streamline:.4,taper:16}}
} satisfies Record<string,{name:string;width:number;options:InkBrush}>;
export type InkData={version:1;strokes:InkStroke[]};
export const EMPTY_INK:InkData={version:1,strokes:[]};
export const INK_WIDTH=1000,INK_HEIGHT=600,INK_POINTS=100000,INK_MAX_BYTES=2_000_000;
const finite=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function validateInk(value:unknown):InkData{
 const bad=()=>{throw Error('This drawing is invalid or too large. Split your work into smaller drawing blocks.');};
 if(!value||typeof value!=='object'||Array.isArray(value))return bad();
 const data=value as InkData;if(data.version!==1||Object.keys(data).some(k=>!['version','strokes'].includes(k))||!Array.isArray(data.strokes)||data.strokes.length>MAX_INK_STROKES)return bad();
 const ids=new Set<string>(),checkedCuts=new Set<InkCut[]>();let points=0,cutReferences=0;
 for(const s of data.strokes){
  if(!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).some(k=>!['id','tool','color','width','points','groupId','binding','brush','cuts'].includes(k))||typeof s.id!=='string'||!/^[-\w]{1,100}$/.test(s.id)||ids.has(s.id)||(s.groupId!==undefined&&(typeof s.groupId!=='string'||!/^[-\w]{1,100}$/.test(s.groupId)))||!['pen','highlighter','line','arrow','rectangle','ellipse'].includes(s.tool)||!/^#[\da-f]{6}$/i.test(s.color)||!finite(s.width,1,32)||!Array.isArray(s.points)||!s.points.length||s.points.length>4000)return bad();
  if(s.brush!==undefined){
   const brush=s.brush;
   if(s.tool!=='pen'||!brush||typeof brush!=='object'||Array.isArray(brush)||
      Object.keys(brush).some(key=>!['pressure','smoothing','streamline','taper','tip','angle','opacity'].includes(key))||
      !finite(brush.pressure,0,1)||!finite(brush.smoothing,0,1)||!finite(brush.streamline,0,1)||!finite(brush.taper,0,32)||
      (brush.tip!==undefined&&!['round','polyline','chisel','graphite'].includes(brush.tip))||
      (brush.angle!==undefined&&!finite(brush.angle,0,180))||
      (brush.opacity!==undefined&&!finite(brush.opacity,.1,1)))return bad();
  }
  if(s.cuts!==undefined&&(!Array.isArray(s.cuts)||s.cuts.length>MAX_INK_CUTS||
   (!checkedCuts.has(s.cuts)&&s.cuts.some(cut=>!Array.isArray(cut)||(cut.length!==5&&cut.length!==6)||!cut.slice(0,4).every(value=>finite(value,-4000,4000))||!finite(cut[4],.01,64)||(cut.length===6&&!finite(cut[5],.01,8))))))return bad();
  if(s.cuts)checkedCuts.add(s.cuts);
  cutReferences+=s.cuts?.length??0;if(cutReferences>MAX_INK_CUT_REFERENCES)return bad();
  ids.add(s.id);points+=s.points.length;if(points>INK_POINTS||s.points.some(p=>!Array.isArray(p)||p.length!==3||!finite(p[0],0,INK_WIDTH)||!finite(p[1],0,INK_HEIGHT)||!finite(p[2],0,1)))return bad();
  if(['line','arrow','rectangle','ellipse'].includes(s.tool)&&s.points.length!==2)return bad();
 }
 const shapes=new Set(data.strokes.filter(isInkShape).map(stroke=>stroke.id));
 for(const stroke of data.strokes){
  const binding=stroke.binding;
  if(binding!==undefined&&(stroke.tool!=='arrow'||!Array.isArray(binding)||binding.length!==2||
      binding[0]===binding[1]||!binding.every(id=>typeof id==='string'&&shapes.has(id))))return bad();
 }
 return data;
}
// A sweep often cuts many overlapping strokes. Store each exact capsule once.
export function serializeInk(data:InkData){
 validateInk(data);
 const legacyLimit=data.strokes.length>800||
  data.strokes.reduce((total,stroke)=>total+stroke.points.length,0)>10_000||data.strokes.some(stroke=>(stroke.cuts?.length??0)>600||stroke.cuts?.some(cut=>cut.length===6)||Boolean(stroke.cuts?.length&&isInkShape(stroke)));
 const plain=legacyLimit?null:JSON.stringify(data);
 if(plain&&plain.length<=320_000&&!data.strokes.some(stroke=>stroke.cuts?.length))return plain;
 const cuts:InkCut[]=[];
 const index=new Map<string,number>();
 const indexedCuts=new Map<InkCut[],number[]>();
 const strokes=data.strokes.map(({cuts:strokeCuts,...stroke})=>{
  if(!strokeCuts)return stroke;
  let references=indexedCuts.get(strokeCuts);
  if(!references){
   references=strokeCuts.map(cut=>{
    const key=JSON.stringify(cut);
    const existing=index.get(key);
    if(existing!==undefined)return existing;
    const id=cuts.length;
    cuts.push(cut);
    index.set(key,id);
    return id;
   });
   indexedCuts.set(strokeCuts,references);
  }
  return {...stroke,cuts:references};
 });
 const sets=new Map<string,number>();
 const cutSets:number[][]=[];
 const setIds=new Map<number[],number>();
 const sharedStrokes=strokes.map(stroke=>{
  if(!('cuts' in stroke)||!stroke.cuts)return stroke;
  const known=setIds.get(stroke.cuts);
  if(known!==undefined)return {...stroke,cuts:known};
  const key=stroke.cuts.join(',');
  const existing=sets.get(key);
  if(existing!==undefined){setIds.set(stroke.cuts,existing);return {...stroke,cuts:existing};}
  const id=cutSets.length;
  cutSets.push(stroke.cuts);
  sets.set(key,id);
  setIds.set(stroke.cuts,id);
  return {...stroke,cuts:id};
 });
 const indexed=JSON.stringify({version:2,cuts,strokes});
 const shared=JSON.stringify({version:2,cuts,cutSets,strokes:sharedStrokes});
 const packed=shared.length<indexed.length?shared:indexed;
 const serialized=!plain||plain.length>320_000||packed.length<plain.length?packed:plain;
 if(serialized.length>INK_MAX_BYTES)throw Error('This drawing has reached its storage limit. Your existing ink is intact.');
 return serialized;
}
export function parseInk(data:unknown){
 const invalid=()=>{throw Error('Invalid drawing data.');};
 if(typeof data!=='string'||data.length>INK_MAX_BYTES)return invalid();
 const value=JSON.parse(data);
 if(value?.version!==2)return validateInk(value);
 if(Object.keys(value).some(key=>!['version','cuts','cutSets','strokes'].includes(key))||
  !Array.isArray(value.cuts)||!Array.isArray(value.strokes)||value.strokes.length>MAX_INK_STROKES)return invalid();
 if(value.cutSets!==undefined&&!Array.isArray(value.cutSets))return invalid();
 let cutReferences=0;
 const decoded=new Map<number[],InkCut[]>();
 const strokes=value.strokes.map((stroke:Omit<InkStroke,'cuts'>&{cuts?:number[]|number})=>{
  if(!stroke||typeof stroke!=='object'||Array.isArray(stroke))return invalid();
  if(stroke.cuts===undefined)return stroke;
  const references=typeof stroke.cuts==='number'&&Number.isSafeInteger(stroke.cuts)&&stroke.cuts>=0
   ? value.cutSets?.[stroke.cuts]:stroke.cuts;
  if(!Array.isArray(references)||references.length>MAX_INK_CUTS)return invalid();
  cutReferences+=references.length;
  if(cutReferences>MAX_INK_CUT_REFERENCES)return invalid();
  let cuts=decoded.get(references);
  if(!cuts){
   cuts=references.map(id=>{
    if(!Number.isSafeInteger(id)||id<0||id>=value.cuts.length)return invalid();
    return value.cuts[id];
   });
   decoded.set(references,cuts);
  }
  return {...stroke,cuts};
 });
 return validateInk({version:1,strokes});
}
// ProseMirror nodes are immutable. Preserve the parsed model through a local
// transaction so unchanged strokes can keep their SVG elements and geometry.
const inkNodes=new WeakMap<{attrs:Record<string,unknown>},InkData>();
export function rememberInkNode(node:{attrs:Record<string,unknown>},data:InkData){
 inkNodes.set(node,data);
}
export function readInkNode(node:{attrs:Record<string,unknown>}){
 const existing=inkNodes.get(node);
 if(existing)return existing;
 const data=parseInk(node.attrs.data);
 rememberInkNode(node,data);
 return data;
}
export function inkBounds(strokes:InkStroke[]){if(!strokes.length)return null;let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
 for(const stroke of strokes)for(const [px,py] of stroke.points){x=Math.min(x,px);y=Math.min(y,py);right=Math.max(right,px);bottom=Math.max(bottom,py);}
 return Number.isFinite(x)?{x,y,right,bottom}:null;}
const n=(v:number)=>Math.round(v*100)/100;
export function transformInk(strokes:InkStroke[],ids:Set<string>,dx:number,dy:number,scale=1):InkStroke[]{
 const box=inkBounds(strokes.filter(s=>ids.has(s.id)));if(!box)return strokes;
 scale=Math.max(.1,Math.min(scale,(INK_WIDTH-box.x)/Math.max(1,box.right-box.x),(INK_HEIGHT-box.y)/Math.max(1,box.bottom-box.y)));
 dx=Math.max(-box.x,Math.min(INK_WIDTH-(box.x+(box.right-box.x)*scale),dx));dy=Math.max(-box.y,Math.min(INK_HEIGHT-(box.y+(box.bottom-box.y)*scale),dy));
 const x=(value:number)=>n(box.x+(value-box.x)*scale+dx);
 const y=(value:number)=>n(box.y+(value-box.y)*scale+dy);
 return strokes.map(stroke=>ids.has(stroke.id)?{
  ...stroke,
  points:stroke.points.map(([px,py,pressure]):InkPoint=>[x(px),y(py),pressure]),
  ...(stroke.cuts?{cuts:stroke.cuts.map(([ax,ay,bx,by,radius,aspect]):InkCut=>[x(ax),y(ay),x(bx),y(by),Math.max(.01,Math.min(64,n(radius*scale))),...(aspect===undefined?[] as []:[aspect] as [number])])}:{})
 }:stroke);
}
export function isInkShape(stroke:InkStroke){
 return stroke.tool==='rectangle'||stroke.tool==='ellipse';
}
export function withBoundInkArrows(strokes:InkStroke[]):InkStroke[]{
 const shapes=new Map(strokes.filter(isInkShape).map(stroke=>[stroke.id,stroke]));
 return strokes.map(stroke=>{
  if(!stroke.binding)return stroke;
  const from=shapes.get(stroke.binding[0]),to=shapes.get(stroke.binding[1]);
  if(!from||!to){
   const detached={...stroke};
   delete detached.binding;
   return detached;
  }
  const center=(shape:InkStroke):InkPoint=>{
   const [a,b]=shape.points;
   return [(a[0]+b[0])/2,(a[1]+b[1])/2,.5];
  };
  const edge=(shape:InkStroke,origin:InkPoint,target:InkPoint):InkPoint=>{
   const [a,b]=shape.points;
   const x=target[0]-origin[0],y=target[1]-origin[1];
   const rx=Math.max(.01,Math.abs(a[0]-b[0])/2),ry=Math.max(.01,Math.abs(a[1]-b[1])/2);
   const factor=shape.tool==='ellipse'?Math.hypot(x/rx,y/ry):Math.max(Math.abs(x/rx),Math.abs(y/ry));
   const t=factor?Math.min(1,1/factor):0;
   return [n(Math.max(0,Math.min(INK_WIDTH,origin[0]+x*t))),n(Math.max(0,Math.min(INK_HEIGHT,origin[1]+y*t))),.5];
  };
  const start=center(from),end=center(to);
  return {...stroke,points:[edge(from,start,end),edge(to,end,start)]};
 });
}

export function expandInkSelection(strokes:InkStroke[],ids:Set<string>){
 const groups=new Set(strokes.filter(stroke=>ids.has(stroke.id)&&stroke.groupId).map(stroke=>stroke.groupId));
 return new Set(strokes.filter(stroke=>ids.has(stroke.id)||groups.has(stroke.groupId)).map(stroke=>stroke.id));
}

export function duplicateInk(strokes:InkStroke[],ids:Set<string>,newId:()=>string){
 const selected=strokes.filter(stroke=>ids.has(stroke.id));
 const box=inkBounds(selected);
 if(!box)return [];
 const dx=box.right+12<=INK_WIDTH?12:box.x>=12?-12:0;
 const dy=box.bottom+12<=INK_HEIGHT?12:box.y>=12?-12:0;
 const groups=new Map<string,string>();
 const copies=new Map(selected.map(stroke=>[stroke.id,newId()]));
 return transformInk(selected,ids,dx,dy).map(stroke=>{
  const copy={...stroke,id:copies.get(stroke.id)!};
  if(stroke.groupId){
   copy.groupId=groups.get(stroke.groupId)??newId();
   groups.set(stroke.groupId,copy.groupId);
  }
  if(stroke.binding){
   const from=copies.get(stroke.binding[0]),to=copies.get(stroke.binding[1]);
   if(from&&to)copy.binding=[from,to];
   else delete copy.binding;
  }
  return copy;
 });
}

export type InkAlignment='left'|'center'|'right'|'top'|'middle'|'bottom';

export function alignInk(strokes:InkStroke[],ids:Set<string>,alignment:InkAlignment){
 const units=new Map<string,InkStroke[]>();
 for(const stroke of strokes){
  if(!ids.has(stroke.id))continue;
  const key=stroke.groupId?'group:'+stroke.groupId:'stroke:'+stroke.id;
  const unit=units.get(key)??[];
  unit.push(stroke);
  units.set(key,unit);
 }
 if(units.size<2)return strokes;
 const box=inkBounds([...units.values()].flat())!;
 const horizontal=['left','center','right'].includes(alignment);
 const anchor=(bounds:typeof box)=>{
  const [start,end]=horizontal?[bounds.x,bounds.right]:[bounds.y,bounds.bottom];
  if(alignment==='left'||alignment==='top')return start;
  if(alignment==='right'||alignment==='bottom')return end;
  return (start+end)/2;
 };
 const updated=new Map<string,InkStroke>();
 for(const unit of units.values()){
  const delta=anchor(box)-anchor(inkBounds(unit)!);
  for(const stroke of transformInk(unit,new Set(unit.map(item=>item.id)),horizontal?delta:0,horizontal?0:delta)){
   updated.set(stroke.id,stroke);
  }
 }
 return strokes.map(stroke=>updated.get(stroke.id)??stroke);
}

export function inkInside(point:InkPoint,polygon:InkPoint[]){let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
function strokeGeometry(s:InkStroke){
 let points=s.points;if(s.tool==='rectangle'){const [a,b]=points;points=[a,[b[0],a[1],.5],b,[a[0],b[1],.5],a];}else if(s.tool==='ellipse'){const [a,b]=points;points=Array.from({length:49},(_,i)=>[(a[0]+b[0])/2+Math.abs(b[0]-a[0])/2*Math.cos(i*Math.PI/24),(a[1]+b[1])/2+Math.abs(b[1]-a[1])/2*Math.sin(i*Math.PI/24),.5] as InkPoint);}
 return points;
}
function segmentDistance(point:InkPoint,a:InkPoint,b:InkPoint){
 const dx=b[0]-a[0],dy=b[1]-a[1];
 const t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(dx*dx+dy*dy||1)));
 return Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dy);
}
function withinSweep(a:InkPoint,b:InkPoint,c:InkPoint,d:InkPoint,radius:number){
 if(Math.max(a[0],b[0])+radius<Math.min(c[0],d[0])||Math.max(c[0],d[0])+radius<Math.min(a[0],b[0])||
    Math.max(a[1],b[1])+radius<Math.min(c[1],d[1])||Math.max(c[1],d[1])+radius<Math.min(a[1],b[1]))return false;
 const side=(p:InkPoint,q:InkPoint,r:InkPoint)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 if(side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)return true;
 return Math.min(segmentDistance(a,c,d),segmentDistance(b,c,d),segmentDistance(c,a,b),segmentDistance(d,a,b))<=radius;
}
function penOutline(s:InkStroke,brush=s.brush??INK_BRUSHES.pen.options):[number,number][]{
 return getStroke(s.points,{
 size:s.width,
 thinning:brush.pressure,
 smoothing:brush.smoothing,
 streamline:brush.streamline,
 ...(brush.taper?{start:{taper:brush.taper},end:{taper:brush.taper}}:{}),
 simulatePressure:s.points.every(point=>point[2]===.5),
 last:true
});
}
type InkBounds={x:number;y:number;right:number;bottom:number};
type HitGeometry={tool:InkStroke['tool'];width:number;brush:InkBrush|undefined;
 points:InkPoint[];bounds:InkBounds;outline?:[number,number][];polygon?:InkPoint[];polygonBounds?:InkBounds};
const hitGeometry=new WeakMap<InkPoint[],HitGeometry>();

function overlapsInkBounds(bounds:InkBounds,a:InkPoint,b:InkPoint,radius:number){
 return Math.max(a[0],b[0])+radius>=bounds.x&&Math.min(a[0],b[0])-radius<=bounds.right&&
  Math.max(a[1],b[1])+radius>=bounds.y&&Math.min(a[1],b[1])-radius<=bounds.bottom;
}

function getHitGeometry(s:InkStroke){
 let geometry=hitGeometry.get(s.points);
 if(!geometry||geometry.width!==s.width||geometry.tool!==s.tool||geometry.brush!==s.brush){
  const points=strokeGeometry(s);
  geometry={points,bounds:inkBounds([{...s,points}])!,tool:s.tool,width:s.width,brush:s.brush};
  hitGeometry.set(s.points,geometry);
 }
 return geometry;
}

function getHitOutline(s:InkStroke,geometry:HitGeometry){
 if(s.tool!=='pen'||s.points.length<2||s.brush?.tip==='polyline'||s.brush?.tip==='chisel')return;
 if(!geometry.polygon){
  geometry.outline??=penOutline(s);
  geometry.polygon=geometry.outline.map(([x,y]):InkPoint=>[n(x),n(y),.5]);
  geometry.polygonBounds=inkBounds([{...s,points:geometry.polygon}])??undefined;
 }
 return geometry.polygonBounds;
}

export function inkHit(s:InkStroke,p:InkPoint,radius=10,previous=p){
 const geometry=getHitGeometry(s);
 const {points,bounds}=geometry;
 const reach=radius+s.width/2+(s.brush?.tip==='chisel'?s.width*.32:0);
 if(overlapsInkBounds(bounds,previous,p,reach)&&
  points.some((to,i)=>withinSweep(previous,p,points[i-1]??to,to,reach)))return true;
 const polygonBounds=getHitOutline(s,geometry);
 const polygon=geometry.polygon;
 return !!polygon&&!!polygonBounds&&overlapsInkBounds(polygonBounds,previous,p,radius)&&
  (inkInside(previous,polygon)||inkInside(p,polygon)||polygon.some((end,index)=>
   withinSweep(previous,p,polygon[index-1]??polygon.at(-1)!,end,radius)));
}
/** Index the exact hit-test bounds so each sample checks nearby strokes only. */
export function indexInkForEraser(strokes:InkStroke[]){
 const cell=48;
 const bins=new Map<number,Map<number,number[]>>();
 const floor=(coordinate:number)=>Math.floor(coordinate/cell);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 strokes.forEach((stroke,index)=>{
  const geometry=getHitGeometry(stroke);
  const outline=getHitOutline(stroke,geometry)??geometry.bounds;
  const {bounds}=geometry;
  const pad=stroke.width*(stroke.brush?.tip==='chisel'?.82:.5)+(stroke.tool==='arrow'?8:0);
  const left=floor(Math.min(bounds.x-pad,outline.x)),right=floor(Math.max(bounds.right+pad,outline.right));
  const top=floor(Math.min(bounds.y-pad,outline.y)),bottom=floor(Math.max(bounds.bottom+pad,outline.bottom));
  minX=Math.min(minX,left);maxX=Math.max(maxX,right);minY=Math.min(minY,top);maxY=Math.max(maxY,bottom);
  for(let y=top;y<=bottom;y++){
   let row=bins.get(y);
   if(!row){row=new Map();bins.set(y,row);}
   for(let x=left;x<=right;x++){
    const bucket=row.get(x);
    if(bucket)bucket.push(index);else row.set(x,[index]);
   }
  }
 });
 return (from:InkPoint,to:InkPoint,radius:number)=>{
  const left=Math.max(minX,floor(Math.min(from[0],to[0])-radius)),right=Math.min(maxX,floor(Math.max(from[0],to[0])+radius));
  const top=Math.max(minY,floor(Math.min(from[1],to[1])-radius)),bottom=Math.min(maxY,floor(Math.max(from[1],to[1])+radius));
  const candidates=new Set<number>();
  for(let y=top;y<=bottom;y++){
   const row=bins.get(y);
   if(!row)continue;
   for(let x=left;x<=right;x++)for(const index of row.get(x)??[])candidates.add(index);
  }
  return candidates;
 };
}
/** Subtract the swept eraser capsule from a freehand stroke's centerline. */
export function eraseInkSegment(stroke:InkStroke,from:InkPoint,to:InkPoint,radius:number,newId:()=>string){
 if(!inkHit(stroke,to,radius,from))return [stroke];
 if(stroke.tool!=='pen'&&stroke.tool!=='highlighter'||stroke.points.length===1)return [];
 const reach=radius+stroke.width/2;
 const fragments:InkStroke[]=[];
 let points:InkPoint[]=[];
 const append=(point:InkPoint)=>{
  const previous=points.at(-1);
  if(!previous||previous[0]!==point[0]||previous[1]!==point[1])points.push(point);
 };
 const finish=()=>{
  if(points.length)fragments.push({...stroke,id:fragments.length?newId():stroke.id,points});
  points=[];
 };
 for(let i=1;i<stroke.points.length;i++){
  const a=stroke.points[i-1],b=stroke.points[i];
  if(!withinSweep(a,b,from,to,reach)){append(a);append(b);continue;}
  const sample=(t:number):InkPoint=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  const distance=(t:number)=>segmentDistance(sample(t),from,to);
  let low=0,high=1;
  // Distance to a segment is convex along the stroke segment.
  for(let k=0;k<24;k++){
   const left=(2*low+high)/3,right=(low+2*high)/3;
   if(distance(left)<=distance(right))high=right;else low=left;
  }
  const middle=(low+high)/2;
  if(distance(middle)>=reach){append(a);append(b);continue;}
  const edge=(outside:number)=>{
   let inside=middle;
   for(let k=0;k<18;k++){
    const probe=(outside+inside)/2;
    if(distance(probe)>reach)outside=probe;else inside=probe;
   }
   return sample(outside);
  };
  if(distance(0)>reach){append(a);append(edge(0));}
  finish();
  if(distance(1)>reach){append(edge(1));append(b);}
 }
 finish();
 return fragments;
}

const noCuts:InkCut[]=[];

/** Strokes with identical cut histories share the result of this sweep. */
export function prepareInkEraser(from:InkPoint,to:InkPoint,radius:number,fringe=0,aspect=1){
 radius=Math.min(64,n(radius+fringe));
 const cut:InkCut=[n(from[0]),n(from[1]),n(to[0]),n(to[1]),radius,...(aspect===1?[] as []:[aspect] as [number])];
 const reach=radius*Math.max(1,aspect);
 const results=new Map<InkCut[],InkCut[]>();
 const contains=(outer:InkCut,inner:InkCut)=>{
  const gap=outer[4]-inner[4];
  if(gap<0||(outer[5]??1)!==(inner[5]??1))return false;
  const margin=gap+.000001,vertical=margin*aspect;
  if(Math.min(inner[0],inner[2])<Math.min(outer[0],outer[2])-margin||
     Math.max(inner[0],inner[2])>Math.max(outer[0],outer[2])+margin||
     Math.min(inner[1],inner[3])<Math.min(outer[1],outer[3])-vertical||
     Math.max(inner[1],inner[3])>Math.max(outer[1],outer[3])+vertical)return false;
  const a:InkPoint=[outer[0],outer[1]/aspect,.5],b:InkPoint=[outer[2],outer[3]/aspect,.5];
  return segmentDistance([inner[0],inner[1]/aspect,.5],a,b)<=gap+.000001&&
   segmentDistance([inner[2],inner[3]/aspect,.5],a,b)<=gap+.000001;
 };
 function applyCuts(cuts:InkCut[]){
  if(cuts.some(existing=>contains(existing,cut)))return cuts;
  const last=cuts.at(-1);
  if(last&&last[2]===cut[0]&&last[3]===cut[1]&&last[4]===radius&&(last[5]??1)===aspect){
   const ax=last[2]-last[0],ay=last[3]-last[1],bx=cut[2]-cut[0],by=cut[3]-cut[1];
   if(Math.abs(ax*by-ay*bx)<.001&&ax*bx+ay*by>=0){
    return [...cuts.slice(0,-1),[last[0],last[1],...cut.slice(2)] as InkCut];
   }
  }
  return [...cuts.filter(existing=>!contains(cut,existing)),cut];
 }
 return (stroke:InkStroke):InkStroke=>{
  const cuts=stroke.cuts??noCuts;
  let updated=results.get(cuts);
  if(updated===cuts||!inkHit(stroke,to,reach+(stroke.tool==='arrow'?8:0),from))return stroke;
  if(!updated){updated=applyCuts(cuts);results.set(cuts,updated);}
  return updated===cuts?stroke:{...stroke,cuts:updated};
 };
}

export function maskInkSegment(stroke:InkStroke,from:InkPoint,to:InkPoint,radius:number,fringe=0,aspect=1):InkStroke[]{
 return [prepareInkEraser(from,to,radius,fringe,aspect)(stroke)];
}
export function paintedInkBounds(stroke:InkStroke){
 const geometry=getHitGeometry(stroke);
 const outline=getHitOutline(stroke,geometry);
 const pad=stroke.width*(stroke.brush?.tip==='chisel'?.83:.5)+(stroke.tool==='arrow'?8:0);
 const raw=geometry.bounds;
 return outline&&stroke.brush?.tip!=='graphite'?outline:{
  x:Math.min(raw.x-pad,outline?.x??Infinity),
  y:Math.min(raw.y-pad,outline?.y??Infinity),
  right:Math.max(raw.right+pad,outline?.right??-Infinity),
  bottom:Math.max(raw.bottom+pad,outline?.bottom??-Infinity),
 };
}

/** Only retire a stroke when its painted bounds are covered by the cut union. */
export function fullyErasedInk(stroke:InkStroke){
 if(!stroke.cuts?.length)return false;
 const bounds=paintedInkBounds(stroke);
 const covered=(box:InkBounds,cuts:InkCut[],depth:number):boolean=>{
  const nearby:InkCut[]=[];
  for(const cut of cuts){
   const [ax,ay,bx,by,radius,aspect=1]=cut;
   if(Math.max(ax,bx)+radius<box.x||Math.min(ax,bx)-radius>box.right||
      Math.max(ay,by)+radius*aspect<box.y||Math.min(ay,by)-radius*aspect>box.bottom)continue;
   const a:InkPoint=[ax,ay/aspect,.5],b:InkPoint=[bx,by/aspect,.5];
   const inside=(x:number,y:number)=>segmentDistance([x,y/aspect,.5],a,b)<radius-.02;
   if(inside(box.x,box.y)&&inside(box.right,box.y)&&inside(box.x,box.bottom)&&inside(box.right,box.bottom))return true;
   nearby.push(cut);
  }
  if(depth===0||nearby.length<2)return false;
  if(box.right-box.x>=box.bottom-box.y){
   const mid=(box.x+box.right)/2;
   return covered({...box,right:mid},nearby,depth-1)&&covered({...box,x:mid},nearby,depth-1);
  }
  const mid=(box.y+box.bottom)/2;
  return covered({...box,bottom:mid},nearby,depth-1)&&covered({...box,y:mid},nearby,depth-1);
 };
 return covered(bounds,stroke.cuts,6);
}

export function inkIntersectsLasso(stroke:InkStroke,polygon:InkPoint[]){
 const points=strokeGeometry(stroke);
 return points.some((point,i)=>inkInside(point,polygon)||i>0&&polygon.some((edge,j)=>
  withinSweep(points[i-1],point,polygon[j-1]??polygon.at(-1)!,edge,0)
 ));
}
function renderChisel(stroke:InkStroke,brush:InkBrush){
 const angle=(brush.angle??35)*Math.PI/180;
 const vertices=stroke.points.map(([x,y,pressure])=>{
  const size=stroke.width*(1+brush.pressure*(pressure-.5))*.5;
  const dx=Math.cos(angle)*size,dy=Math.sin(angle)*size;
  return [[x-dx,y-dy],[x+dx,y+dy]];
 });
 const coord=(point:number[])=>`${n(point[0])} ${n(point[1])}`;
 // Give the flat nib a narrow edge even when it travels along its own axis.
 const nib=stroke.width*.16;
 const sweep=vertices.slice(1).map(([a,b],i)=>{
  const [c,d]=vertices[i];
  const forward=(d[0]-c[0])*(a[1]-c[1])-(d[1]-c[1])*(a[0]-c[0]);
  return `M${(forward>=0?[c,d,b,a]:[a,b,d,c]).map(coord).join('L')}Z`;
 }).join('');
 const edges=vertices.map(([a,b])=>`M${coord(a)}L${coord(b)}`).join('');
 const center=stroke.points.map((point,i)=>`${i?'L':'M'}${coord(point)}`).join('');
 return `<path fill="${stroke.color}" d="${sweep}"/><path fill="none" stroke="${stroke.color}" stroke-width="${n(nib)}" stroke-linecap="round" d="${edges}${center}"/>`;
}
// Simplify only the displayed outline. Keep all editable pressure samples
// and use the original outline for hit testing and erasing.
function compactOutline<T extends [number,number] | InkPoint>(outline:T[],tolerance:number){
 if(outline.length<4)return outline;
 const points=outline.map(([x,y]):InkPoint=>[x,y,.5]);
 const keep=new Uint8Array(points.length);
 const last=points.length-1;
 keep[0]=keep[last]=1;
 const pending:Array<[number,number]>=[[0,last]];
 while(pending.length){
  const [start,end]=pending.pop()!;
  let furthest=0,distance=tolerance;
  for(let i=start+1;i<end;i++){
   const next=segmentDistance(points[i],points[start],points[end]);
   if(next>distance){furthest=i;distance=next;}
  }
  if(furthest){keep[furthest]=1;pending.push([start,furthest],[furthest,end]);}
 }
 return outline.filter((_,index)=>keep[index]);
}
/** A committed eraser sweep can be represented by its bends rather than every pointer sample. */
export function maskInkSweep(strokes:InkStroke[],samples:InkPoint[],radius:number,fringe=0){
 const points=compactOutline(samples,.12);
 if(!points.length)return strokes;
 let next=strokes;
 for(let index=0;index<points.length;index++){
  const start=points[Math.max(0,index-1)],end=points[index];
  const updated=next.flatMap(stroke=>maskInkSegment(stroke,start,end,radius,fringe));
  if(updated.length!==next.length||updated.some((stroke,i)=>stroke!==next[i]))next=updated;
 }
 return next;
}

function renderInkCuts(cuts:InkCut[]){
 const groups=new Map<string,{path:string;lastX:number;lastY:number;radius:number;aspect:number}>();
 for(const [ax,ay,bx,by,radius,aspect=1] of cuts){
  const key=`${radius}:${aspect}`;
  const group=groups.get(key);
  const segment=group&&group.lastX===ax&&group.lastY===ay
   ? `L${bx} ${by/aspect}`
   : `M${ax} ${ay/aspect}L${bx} ${by/aspect}`;
  groups.set(key,{path:(group?.path??'')+segment,lastX:bx,lastY:by,radius,aspect});
 }
 return Array.from(groups.values(),({path,radius,aspect})=>
  `<path d="${path}"${aspect===1?'':` transform="scale(1 ${aspect})"`} fill="none" stroke="black" stroke-width="${radius*2}" stroke-linecap="round" stroke-linejoin="round"/>`
 ).join('');
}
function strokeShape(s:InkStroke,stable=false){
 const brush:InkBrush=s.brush??INK_BRUSHES.pen.options;
 const common=`fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"`,a=s.points[0],b=s.points.at(-1)!;let shape='';
 if(s.tool==='rectangle')shape=`<rect ${common} x="${n(Math.min(a[0],b[0]))}" y="${n(Math.min(a[1],b[1]))}" width="${n(Math.abs(b[0]-a[0]))}" height="${n(Math.abs(b[1]-a[1]))}"/>`;
 else if(s.tool==='ellipse')shape=`<ellipse ${common} cx="${n((a[0]+b[0])/2)}" cy="${n((a[1]+b[1])/2)}" rx="${n(Math.abs(b[0]-a[0])/2)}" ry="${n(Math.abs(b[1]-a[1])/2)}"/>`;
 else if(s.tool==='arrow'){
  const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
  const tip=Math.min(Math.max(8,s.width*3),Math.hypot(b[0]-a[0],b[1]-a[1])/2);
  const wing=(offset:number)=>`${n(b[0]-tip*Math.cos(angle+offset))} ${n(b[1]-tip*Math.sin(angle+offset))}`;
  shape=`<path ${common} d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}M${wing(-.55)}L${b[0]} ${b[1]}L${wing(.55)}"/>`;
 }
 else if(s.tool==='line')shape=`<path ${common} d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}"/>`;
 else if(s.tool==='pen'&&brush.tip==='chisel')shape=renderChisel(s,brush);
 else if(s.points.length===1)shape=`<circle cx="${a[0]}" cy="${a[1]}" r="${s.width/2}" fill="${s.color}"/>`;
 else if(s.tool==='highlighter')shape=`<polyline ${common} points="${s.points.map(p=>`${p[0]},${p[1]}`).join(' ')}"/>`;
 else if(brush.tip==='polyline')shape=`<polyline ${common} points="${s.points.map(p=>`${p[0]},${p[1]}`).join(' ')}"/>`;
 else {
  const geometry=stable?getHitGeometry(s):undefined;
  const pressureOutline=geometry?(geometry.outline??=penOutline(s,brush)):penOutline(s,brush);
  const outline=compactOutline(pressureOutline,Math.min(.12,s.width/20));
  const path=outline.map(([x,y],i)=>`${i?'L':'M'}${n(x)} ${n(y)}`).join('');
  shape=`<path fill="${s.color}" d="${path}Z"/>`;
  if(brush.tip==='graphite'){
   const center=s.points.map((point,i)=>`${i?'L':'M'}${point[0]} ${point[1]}`).join('');
   shape=`<g opacity=".48">${shape}</g><path fill="none" stroke="${s.color}" stroke-width="${n(s.width*.55)}" stroke-linecap="round" stroke-dasharray=".25 1.35 1.2 .65" opacity=".65" d="${center}"/>`;
  }
 }
 return shape;
}

const shapesByPoints=new WeakMap<InkPoint[],{tool:InkStroke['tool'];width:number;color:string;brush:InkBrush|undefined;shape:string}>();
export function renderInkMask(cuts:InkCut[],id:string,bounds?:InkBounds){
 const {x,y,right,bottom}=bounds??{x:-64,y:-64,right:1064,bottom:664};
 const relevant=bounds?cuts.filter(([ax,ay,bx,by,radius,aspect=1])=>
  Math.max(ax,bx)+radius>=x&&Math.min(ax,bx)-radius<=right&&
  Math.max(ay,by)+radius*aspect>=y&&Math.min(ay,by)-radius*aspect<=bottom
 ):cuts;
 const width=right-x,height=bottom-y;
 return `<mask id="${id}" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${width}" height="${height}"><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="white"/>${renderInkCuts(relevant)}</mask>`;
}

function renderStroke(s:InkStroke,maskId?:string,masks?:Map<string,string>,stable=Boolean(masks)){
 let cached=masks?shapesByPoints.get(s.points):undefined;
 if(!cached||cached.tool!==s.tool||cached.width!==s.width||cached.color!==s.color||cached.brush!==s.brush){
  cached={tool:s.tool,width:s.width,color:s.color,brush:s.brush,shape:strokeShape(s,stable)};
  if(masks)shapesByPoints.set(s.points,cached);
 }
 let shape=cached.shape;
 if(s.cuts?.length){
  const key=masks?JSON.stringify(s.cuts):'';
  const existing=masks?.get(key);
  const id=existing??maskId??'note-ink-cut-'+(++nextMask);
  const definition=existing?'':`<defs>${renderInkMask(s.cuts,id)}</defs>`;
  masks?.set(key,id);
  shape=`${definition}<g mask="url(#${id})">${shape}</g>`;
 }
 const opacity=s.tool==='highlighter'?.28:s.brush?.opacity??1;
 return `<g data-ink-id="${s.id}"${opacity<1?` opacity="${opacity}"`:''}>${shape}</g>`;
}
export function renderInkStroke(stroke:InkStroke){return renderStroke(stroke);}
export function renderCommittedInkStroke(stroke:InkStroke){return renderStroke(stroke,undefined,undefined,true);}
export function renderInkStrokes(strokes:InkStroke[],maskScope?:number){
 const masks=new Map<string,string>();
 return strokes.map((stroke,index)=>renderStroke(stroke,maskScope===undefined?undefined:`note-ink-export-${maskScope}-${index}`,masks)).join('');
}
export function renderInk(data:InkData,label='Handwriting',stretch=false,maskScope?:number){validateInk(data);const safe=label.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 600"${stretch?' preserveAspectRatio="none"':''} role="img" aria-label="${safe}" style="display:block;width:100%;height:auto;max-width:100%">${renderInkStrokes(data.strokes,maskScope)}</svg>`;}

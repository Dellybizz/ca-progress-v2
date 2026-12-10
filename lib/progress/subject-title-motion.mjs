const clamp=value=>Math.max(0,Math.min(1,value));
// Geometry is relative to the independently scrolling chapter pane, not the document.
export function subjectTitleMotion(sections,distance=28,reduced=false){
  if(!sections.length)return [{opacity:1,offset:0}];
  const enter=top=>reduced?Number(top<=0):clamp((distance-top)/distance);
  const exit=bottom=>reduced?Number(bottom<=0):clamp((distance-bottom)/distance);
  const entries=sections.map(section=>enter(section.top));
  const lastExit=exit(sections.at(-1).bottom);
  const defaultOpacity=clamp(1-entries[0]+lastExit);
  const offset=(value)=>reduced?0:value;
  return [{opacity:defaultOpacity,offset:offset(lastExit>0?12*(1-lastExit):-12*entries[0])},
    ...sections.map((section,index)=>{
      const incoming=entries[index];
      const outgoing=index===sections.length-1?lastExit:entries[index+1];
      return {opacity:clamp(incoming-outgoing),offset:offset(12*(1-incoming)-12*outgoing)};
    })];
}

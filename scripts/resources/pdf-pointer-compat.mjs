// Narrow, fail-closed patch against the integrity-pinned EmbedPDF 3.6.0 stage.
// Like Notes fullscreen input, refresh live geometry before processing input.
export function patchPdfPointerBundle(source){
 const replace=(before,after)=>{
  if(source.split(before).length!==2)throw Error('Unexpected EmbedPDF pointer implementation: '+before.slice(0,80));
  source=source.replace(before,after);
 };
 replace('const r = n.hub ?? null, o = [], s = () => t.setViewportSize({ width: e.clientWidth, height: e.clientHeight }), i = new ResizeObserver(s);',
 'let caWidth = 0, caHeight = 0;\n  const r = n.hub ?? null, o = [], s = () => { const w = e.clientWidth, h = e.clientHeight; if (w > 0 && h > 0 && (w !== caWidth || h !== caHeight)) { caWidth = w; caHeight = h; t.setViewportSize({ width: w, height: h }); } }, i = new ResizeObserver(s);');
 replace('i.observe(e), s(), o.push(() => i.disconnect());\n  let a = null;',
 'i.observe(e), s(), o.push(() => i.disconnect());\n  for (const event of ["pointerdown", "pointermove", "pointerup", "wheel", "gesturechange"]) { e.addEventListener(event, s, true); o.push(() => e.removeEventListener(event, s, true)); }\n  e.ownerDocument.addEventListener("fullscreenchange", s); o.push(() => e.ownerDocument.removeEventListener("fullscreenchange", s));\n  let a = null;');
 replace('const v = e.getBoundingClientRect(), S = { x: g.clientX - v.left, y: g.clientY - v.top };',
 's(); const v = e.getBoundingClientRect(), S = { x: (g.clientX - v.left) * (v.width > 0 ? e.clientWidth / v.width : 1), y: (g.clientY - v.top) * (v.height > 0 ? e.clientHeight / v.height : 1) };');
 replace('const Fe = e.getBoundingClientRect();\n    return { x: Z - Fe.left, y: fe - Fe.top };',
 'const Fe = e.getBoundingClientRect();\n    return { x: (Z - Fe.left) * (Fe.width > 0 ? e.clientWidth / Fe.width : 1), y: (fe - Fe.top) * (Fe.height > 0 ? e.clientHeight / Fe.height : 1) };');
 return source;
}

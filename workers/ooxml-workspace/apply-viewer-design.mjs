import {copyFile,readFile,writeFile} from 'node:fs/promises';

const upstream=new URL('../../vendor/office-open-xml-viewer/site/',import.meta.url);
await copyFile(new URL('./try.astro',import.meta.url),new URL('src/pages/try.astro',upstream));

const renderer=new URL('src/lib/try.ts',upstream);
let source=await readFile(renderer,'utf8');
function replace(from,to){
 if(!source.includes(from))throw Error('Upstream viewer integration changed: '+from);
 source=source.replace(from,to);
}
replace("  units: number; // pages", "  find?: { query(value: string): Promise<number>; next(): Promise<unknown>; previous(): Promise<unknown>; clear(): void };\n  zoom?: { in(): void; out(): void; fit(): void; scale(): number };\n  units: number; // pages");
replace("  onProgress?: (progress: Readonly<RenderProgress>) => void,", "  onProgress?: (progress: Readonly<RenderProgress>) => void,\n  onScaleChange?: (scale: number) => void,\n  scrollPages = false,");
for(const [type,format,unit] of [['PptxScrollViewer','pptx','Slides'],['DocxScrollViewer','docx','Pages']]){
 replace("const viewerOptions: "+type+"Options = {","const viewerOptions: "+type+"Options = {\n    onScaleChange,");
 const mount="mountAll"+unit;
 const start=source.indexOf("const "+mount+" =");
 const end=source.indexOf("\n  }",source.indexOf("finalUnits: viewer.waitUntilLayoutComplete().then("+mount+")",start));
 if(start<0||end<0)throw Error('Cannot locate upstream '+format+' result');
 const chunk=source.slice(start,end);
 const find=format==='docx'?"find: { query: async (value) => (await viewer.findText(value)).length, next: () => viewer.findNext(), previous: () => viewer.findPrev(), clear: () => viewer.clearFind() }, ":"";
 const zoom=find+"zoom: { in: () => viewer.zoomIn(), out: () => viewer.zoomOut(), fit: () => viewer.fitWidth(), scale: () => viewer.getScale() },";
 source=source.slice(0,start)+chunk.replaceAll("format: '"+format+"',","format: '"+format+"', "+zoom)+source.slice(end);
}
source=source.replaceAll('viewerOptions.overscan = availableUnits;', 'if (!scrollPages) viewerOptions.overscan = availableUnits;')
 .replace('viewerOptions.overscan = viewer.pageCount;', 'if (!scrollPages) viewerOptions.overscan = viewer.pageCount;')
 .replace('viewerOptions.overscan = viewer.slideCount;', 'if (!scrollPages) viewerOptions.overscan = viewer.slideCount;')
 .replaceAll('overscan: 0,', 'overscan: scrollPages ? 1 : 0,');
await writeFile(renderer,source);

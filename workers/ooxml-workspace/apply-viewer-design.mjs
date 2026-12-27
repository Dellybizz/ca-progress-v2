import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {fontFaces,interAssetPath} from '../../scripts/design/font-faces.mjs';

import {iconSvg} from '../../scripts/assets/icons.mjs';

const upstream=new URL('../../vendor/office-open-xml-viewer/site/',import.meta.url);
const root=new URL('../../',import.meta.url);
const registry=await readFile(new URL('app/styles/tokens.css',root),'utf8');
const interfaceFont=registry.match(/--font-sans:\s*([^;]+);/)?.[1];
if(!interfaceFont)throw Error('Shared interface font is missing');
const catalog=JSON.parse(await readFile(new URL('config/assets/icon-catalog.json',root),'utf8'));
const sourcePage=await readFile(new URL('./try.astro',import.meta.url),'utf8');
const icons=Object.fromEntries([...sourcePage.matchAll(/icons\["([\w-]+)"\]/g)].map(([,name])=>[name,iconSvg(catalog,name,catalog.metrics.sizes.control)]));
const application=sourcePage.replace(/^---\r?\n/,'---\nconst icons = '+JSON.stringify(icons)+';\n');
const typography=`<style is:global>\n${fontFaces}\n.cp-nav,.cp-viewer {--font-sans:${interfaceFont}}\n</style>\n`;
await writeFile(new URL('src/pages/try.astro',upstream),application+'\n'+typography);
const font=interAssetPath.slice(1);
await mkdir(new URL('public/'+font.slice(0,font.lastIndexOf('/')+1),upstream),{recursive:true});
await copyFile(new URL('public/'+font,root),new URL('public/'+font,upstream));
await copyFile(new URL('public/fonts/inter-OFL.txt',root),new URL('public/inter-OFL.txt',upstream));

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

import {readFileSync,writeFileSync,readdirSync,existsSync} from "node:fs";
import {resolve,join,relative} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT=fileURLToPath(new URL("../../",import.meta.url));
const tags=new Set(["path","circle","rect","line","polyline","polygon","ellipse","g"]);
const attributes=new Set(["d","x","y","x1","x2","y1","y2","cx","cy","r","rx","ry","width","height","points","fill","stroke","strokeWidth","strokeLinecap","strokeLinejoin","fillRule","clipRule","transform","opacity","strokeOpacity","fillOpacity"]);
const exceptions={
 "components/ui/icon.tsx":1, // sole UI icon renderer
 "components/brand/brand-logo.tsx":1, // approved vector brand artwork
 "components/notes/ca-format-picker.tsx":1, // actual template previews, not an action icon
 "components/study/study-timer.tsx":1, // progress visualisation
 "components/public/public-showcase.tsx":1, // isolated tour timer: live elapsed-time progress visualisation, not an action glyph
 "components/tests/exam-history.tsx":1, // plotted data
};
const standalone=["public/viewers/spreadsheet/index.html"];
const read=(root,p)=>readFileSync(join(root,p),"utf8");
const escape=s=>String(s).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const attrName=k=>k.replace(/[A-Z]/g,c=>"-"+c.toLowerCase());
function validateNode(node){
 if(!tags.has(node.tag)||!node.attrs||typeof node.attrs!=="object")throw Error("Unapproved icon geometry");
 for(const [name,val] of Object.entries(node.attrs)){
  if(!attributes.has(name)||typeof val!=="string"||/[<>]|url\s*\(|javascript:/i.test(val))throw Error("Unapproved icon attribute: "+name);
 }
 for(const child of node.children??[])validateNode(child);
}
function nodeSvg(node){
 const attrs=Object.entries(node.attrs).map(([k,v])=>attrName(k)+'="'+escape(v)+'"').join(" ");
 return "<"+node.tag+(attrs?" "+attrs:"")+(node.children?.length?">"+node.children.map(nodeSvg).join("")+"</"+node.tag+">":"/>");
}
export function getIcon(catalog,name){const key=catalog.aliases[name]??name;const glyph=catalog.icons[key];if(!glyph)throw Error("Unknown semantic icon: "+name);return glyph;}
export function iconSvg(catalog,name,size){
 const glyph=getIcon(catalog,name);
 return '<svg width="'+size+'" height="'+size+'" viewBox="'+escape(glyph.viewBox)+'" fill="'+escape(glyph.fill)+'" stroke="'+escape(glyph.stroke)+'" stroke-width="'+catalog.metrics.stroke[glyph.source==="embedpdf"?"viewer":"normal"]+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+glyph.nodes.map(nodeSvg).join("")+'</svg>';
}
function walk(root,dir){
 if(!existsSync(join(root,dir)))return [];
 return readdirSync(join(root,dir),{withFileTypes:true}).flatMap(e=>{
  const path=join(dir,e.name);
  return e.isDirectory()?walk(root,path):[path];
 });
}
export function syncIcons({check=false,root=ROOT}={}){
 const catalog=JSON.parse(read(root,"config/assets/icon-catalog.json"));
 if(catalog.schema!==1||Object.values(catalog.metrics.sizes).some(n=>!Number.isFinite(n)||n<=0)||Object.values(catalog.metrics.stroke).some(n=>!Number.isFinite(n)||n<=0))throw Error("Invalid icon metrics");
 for(const [name,glyph] of Object.entries(catalog.icons)){
  if(!catalog.sources[glyph.source]||!/^-?\d+(?:\.\d+)? -?\d+(?:\.\d+)? \d+(?:\.\d+)? \d+(?:\.\d+)?$/.test(glyph.viewBox)||!["none","currentColor"].includes(glyph.fill)||!["none","currentColor"].includes(glyph.stroke)||!glyph.nodes.length)throw Error("Invalid semantic icon "+name);
  if(["lucide","tabler","phosphor"].includes(glyph.source)&&(!glyph.upstreamPath||!/^[a-f0-9]{64}$/.test(glyph.sha256)))throw Error("Missing upstream provenance for "+name);
  glyph.nodes.forEach(validateNode);
 }
 for(const [name,key] of Object.entries(catalog.aliases)){
  if(catalog.icons[name]||!catalog.icons[key])throw Error("Invalid icon alias "+name);
 }
 for(const [name,key] of Object.entries(catalog.viewerAliases))if(getIcon(catalog,key).source!=="embedpdf")throw Error("Viewer compatibility lost for "+name);
 for(const source of Object.values(catalog.sources))for(const license of [source.licensePath,source.additionalLicensePath].filter(Boolean))if(!existsSync(join(root,license)))throw Error("Missing icon license: "+license);
 const files=["app","components","lib","apps/mobile/src"].flatMap(dir=>walk(root,dir));
 const failures=[];
 for(const p of files){
  if(!/\.(?:tsx|jsx|ts|js)$/.test(p))continue;
  const text=read(root,p),path=relative(root,join(root,p)).replaceAll("\\","/");
  if(/(?:from\s*|import\s*\(\s*|require\s*\(\s*)["'](?:lucide-react|@tabler\/icons-react|@phosphor-icons\/react|react-icons(?:\/[^"']*)?)["']/.test(text))failures.push(path+": use the central Icon renderer instead of a second family import");
  if(!/\.(?:tsx|jsx)$/.test(p))continue;
  const count=(text.match(/<svg\b/g)||[]).length;
  if(count>(exceptions[path]??0))failures.push(path+": new inline SVG; register a semantic icon, or document a genuine non-icon illustration/data visual");
 }
 if(failures.length)throw Error(failures.join("\n"));
 for(const p of standalone){
  const original=read(root,p);
  let matches=0;
  const expected=original.replace(/<!-- ca-icon:([\w-]+):([\w-]+) -->[\s\S]*?<!-- \/ca-icon -->/g,(_,name,size)=>{
   matches++;const dimension=catalog.metrics.sizes[size];if(!dimension)throw Error("Unknown icon size role "+size);return "<!-- ca-icon:"+name+":"+size+" -->"+iconSvg(catalog,name,dimension)+"<!-- /ca-icon -->";
  });
  if(!matches)throw Error("Missing generated icon markers in "+p);
  if(check&&expected!==original)throw Error("Stale standalone icon in "+p+"; run npm run assets:sync");
  if(!check&&expected!==original)writeFileSync(join(root,p),expected);
 }
 console.log("Central icon governance passed: "+Object.keys(catalog.icons).length+" glyphs, "+Object.keys(catalog.aliases).length+" aliases, "+Object.keys(catalog.viewerAliases).length+" preserved viewer names.");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))syncIcons({check:process.argv.includes("--check")});

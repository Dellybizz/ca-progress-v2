import {readFileSync, readdirSync} from "node:fs";
import {join, sep} from "node:path";
const read = p => readFileSync(p,"utf8");
const config = JSON.parse(read("config/design/style-entrypoints.json"));
const imports = [...read(config.root).matchAll(/@import\s+["']([^"']+)["']\s*;/g)].map(m=>m[1]);
if (JSON.stringify(imports)!==JSON.stringify(config.imports))
  throw Error("Global cascade changed; migrate through the reviewed design entrypoint manifest.");
if(imports[0]!=="./styles/tokens.css" || imports[1]!=="./styles/framework.css")
  throw Error("Token registry and generated Tailwind bridge must load first.");
const approved = new Set(config.approvedGlobalFiles);
function walk(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    const path=join(dir,e.name).split(sep).join("/");
    return e.isDirectory()?walk(path):[path];
  });
}
const sources=[...walk("app"),...walk("components"),...walk("lib")];
const failures=[];
for (const p of sources) {
  if (p==="app/styles/framework.css") continue; // exact generated file is independently validated
  if (p.endsWith(".css")) {
    if(!p.endsWith(".module.css")&&!approved.has(p)) failures.push(p+": new global CSS must be reviewed and registered; use a scoped CSS module or ca: utilities.");
    const css=read(p).replace(/\/\*[\s\S]*?\*\//g,"");
    if(/@(?:theme|tailwind|utility|custom-variant|config|plugin)\b|@import\s+["']tailwindcss/.test(css)) failures.push(p+": Tailwind configuration belongs only in the generated central bridge.");
    for (const m of css.matchAll(/@apply\s+([^;{}]+);/g)) {
      for (const candidate of m[1].trim().split(/\s+/)) if(!candidate.startsWith("ca:") || /[\[\]!]/.test(candidate)) failures.push(p+": invalid ungoverned @apply "+candidate);
    }
  }
  if (/\.(?:tsx|jsx|ts|js)$/.test(p)) {
    const code=read(p);
    if (/\bwhile(?:Hover|Tap)\s*=/.test(code)) failures.push(p + ": use the shared interaction motion adapter for hover and press feedback.");
    if (p !== "components/ui/layout-motion.tsx" && /\b(?:layoutId|layoutDependency|layoutScroll)\s*=/.test(code)) {
      failures.push(p + ": use the shared layout motion primitives and token settings.");
    }
    // Stock utility timings would create a separate motion scale.
    for (const match of code.matchAll(/(?:^|[\s"'\x60])ca:(?:[\w@-]+:)*(?:duration-\d+|delay-\d+|ease-(?:linear|in|out|in-out)|animate-(?:spin|ping|pulse|bounce))(?=[\s"'\x60<>]|$)/gm)) {
      failures.push(p + ": use the shared motion tokens instead of " + match[0].trim());
    }
    // Arbitrary values and important flags bypass token governance. Use CSS
    // modules for measured geometry and central named utilities for UI styling.
    for(const m of code.matchAll(/(?:^|[\s"'`])ca:[^\s"'`<>]+/gm)){
      const candidate=m[0].trim().replace(/^["'`]/,"");
      if (candidate.includes("[") || candidate.includes("!") || candidate.includes("${")) failures.push(p+": unmanaged or dynamic Tailwind utility "+candidate.slice(0,120));
    }
  }
}
if(failures.length) throw Error(failures.join("\n"));
console.log("Global styling architecture passed: one Tailwind bridge, one reviewed global cascade, scoped feature styles.");

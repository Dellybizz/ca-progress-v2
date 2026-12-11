import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {test} from "node:test";
import {createHash} from "node:crypto";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const catalog=JSON.parse(read("config/assets/catalog.json"));
test("Central public asset catalogue is synchronized, fingerprinted and byte-exact",()=>{
 const result=spawnSync(process.execPath,["scripts/assets/sync.mjs","--check"],{encoding:"utf8"});
 assert.equal(result.status,0,result.stderr||result.stdout);
 const urls=new Set();for(const entry of Object.values(catalog.entries)){assert.match(entry.url,/^\/assets\/v1\/[0-9a-f]{40}\//);assert.ok(!urls.has(entry.url));urls.add(entry.url);assert.ok(entry.bytes>0);}
 const manifest=JSON.parse(read("public/assets/manifest.json"));assert.equal(Object.keys(manifest.assets).length,Object.keys(catalog.entries).length);
});
test("Public image inventory is complete and excludes private or dynamic storage",()=>{
 const allowed=new Set(Object.values(catalog.entries).map(e=>e.source));
 for(const dir of ["brand","icons","onboarding","resources-preview","providers"]){for(const entry of readdirSync(new URL("../public/"+dir,import.meta.url),{withFileTypes:true})){if(entry.isFile()&&/\.(svg|png|webp|ico|jpg)$/i.test(entry.name))assert.ok(allowed.has(dir+"/"+entry.name),"Unregistered asset "+dir+"/"+entry.name);}}
 for(const e of Object.values(catalog.entries))assert.doesNotMatch(e.source,/^(api|uploads|private|users)\//);
});
test("Worker caches only explicitly registered public paths and retains offline boundary",()=>{
 const worker=read("public/sw.js");assert.match(worker,/STATIC_PUBLIC\.has\(url\.pathname\)/);assert.match(worker,/!request\.headers\.has\("authorization"\)/);assert.match(worker,/PUBLIC_ASSETS\.revision/);assert.match(worker,/cache\.put\("\/offline", shell\)/);assert.match(read("public/_headers"),/\/assets\/v1\/\*[\s\S]*max-age=31536000, immutable/);assert.match(read("scripts/build-cloudflare.mjs"),/copyFileSync\(path\.join\(root,'public','_headers'\)/);
});
test("Original provider logo bytes are preserved",()=>{
 const source=read("components/auth/onboarding/provider-logos.ts");for(const [name,id] of [["googleLogo","provider.google"],["linkedinLogo","provider.linkedin"]]){const original=source.match(new RegExp('export const '+name+'="data:image/png;base64,([^"]+)"'))?.[1];assert.ok(original);const bytes=readFileSync(new URL("../public/"+catalog.entries[id].source,import.meta.url));assert.equal(createHash("sha256").update(bytes).digest("hex"),createHash("sha256").update(Buffer.from(original,"base64")).digest("hex"));}
});

test("Brand placement and vector artwork have a shared source of truth",()=>{
 assert.match(read("components/brand/brand-logo.tsx"),/brandPlacements\[placement\]/);
 assert.match(read("lib/exports/progress-pdf.mjs"),/brandPdfMark\(\)/);
 assert.match(read("components/ui/icon.tsx"),/iconSizes\.normal/);
 assert.match(read("AGENTS.md"),/docs\/design\/ASSET-SYSTEM\.md/);
});

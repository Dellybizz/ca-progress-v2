import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {syncIcons, getIcon, iconSvg} from '../scripts/assets/icons.mjs';
import {brandColors, brandPdfMark} from '../config/assets/brand-geometry.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const catalog=JSON.parse(read('config/assets/icon-catalog.json'));
test('canonical geometry, source notices and generated static controls pass governance',()=>syncIcons({check:true}));
test('all three selected upstream families have actual versioned glyphs and notices',()=>{
 for(const source of ['lucide','tabler','phosphor']){
  const glyphs=Object.values(catalog.icons).filter(g=>g.source===source);
  assert.ok(glyphs.length);
  assert.match(catalog.sources[source].version,/^\d+\.\d+\.\d+$/);
  assert.match(read(catalog.sources[source].licensePath),/copyright/i);
  for(const glyph of glyphs)assert.match(glyph.sha256,/^[a-f0-9]{64}$/);
 }
});
test('all 26 exact existing viewer shapes are retained',()=>{
 const paths=Object.fromEntries(Object.entries(catalog.viewerAliases).map(([n,k])=>[n,catalog.icons[k].nodes.map(x=>x.attrs.d)]));
 assert.equal(Object.keys(paths).length,26);
 assert.equal(createHash('sha256').update(JSON.stringify(paths)).digest('hex'),'b7c085f6a0dfafdfcc670bfa127bb1bee0f8a9e2cbc366ee01337e7af691ca20');
});
test('semantic aliases inherit geometry; HTML uses same named size and stroke',()=>{
 for(const [alias,key] of Object.entries(catalog.aliases))assert.equal(getIcon(catalog,alias),getIcon(catalog,key));
 const svg=iconSvg(catalog,'x',catalog.metrics.sizes.normal);
 assert.ok(read('public/viewers/spreadsheet/index.html').includes(svg));
 assert.match(svg,/aria-hidden="true"/);
 assert.match(iconSvg(catalog,catalog.viewerAliases.zoomIn,20),/stroke-width="2"/);
 assert.doesNotMatch(svg,/https?:/);
});
test('brand palette retains exact print colors and shared logo palette',()=>{
 assert.equal(brandColors.ink,'#181a1e');assert.equal(brandColors.green,'#3da422');
 assert.match(brandPdfMark(),/0\.094 0\.102 0\.118 rg/);
 assert.match(brandPdfMark(),/0\.239 0\.643 0\.133 rg/);
 assert.match(read('components/brand/brand-logo.tsx'),/brandColors/);
});
test('governance rejects additional raw SVGs and second icon libraries',()=>{
 const root=mkdtempSync(join(tmpdir(),'ca-icon-test-'));
 try{
  const files=['config/assets/icon-catalog.json','public/viewers/spreadsheet/index.html',...Object.values(catalog.sources).flatMap(s=>[s.licensePath,s.additionalLicensePath].filter(Boolean))];
  for(const file of files){mkdirSync(dirname(join(root,file)),{recursive:true});copyFileSync(new URL('../'+file,import.meta.url),join(root,file));}
  mkdirSync(join(root,'app'));const page=join(root,'app/page.tsx');
  writeFileSync(page,'export default () => <svg/>;');
  assert.throws(()=>syncIcons({check:true,root}),/new inline SVG/);
  writeFileSync(page,'import { X } from "lucide-react";');
  assert.throws(()=>syncIcons({check:true,root}),/second family import/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

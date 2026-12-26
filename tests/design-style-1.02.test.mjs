import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
const read=p=>readFileSync(p,"utf8");
test("1.02 generated styling architecture is governed by the token registry",()=>{
  for(const script of ["utility-framework","style-architecture"]) assert.match(execFileSync(process.execPath,["scripts/design/"+script+".mjs"],{encoding:"utf8"}),/in sync|passed/);
  const pkg=JSON.parse(read("package.json"));
  assert.equal(pkg.devDependencies.tailwindcss,"4.1.18");
  assert.equal(pkg.devDependencies["@tailwindcss/postcss"],"4.1.18");
  assert.match(read("postcss.config.mjs"),/@tailwindcss\/postcss/);
});
test("1.02 compiles the real global CSS, using only CA tokens and preserving shared controls",async()=>{
  const input=read("app/globals.css")+'\n@source inline("ca:bg-ui-surface ca:text-ui-text ca:p-4 ca:rounded-ui-md ca:shadow-ui-sm ca:tablet:grid ca:min-h-touch ca:dark:bg-ui-surface ca:bg-red-500");';
  const {css}=await postcss([tailwind({base:process.cwd(),optimize:false})]).process(input,{from:"app/globals.css"});
  assert.match(css,/\.ui-card__body\s*\{\s*padding:\s*var\(--size-16\)/);
  assert.match(css,/\.ui-empty__action\s*\{\s*margin-top:\s*var\(--size-12\)/);
  assert.match(css,/\.ca\\:bg-ui-surface\s*\{\s*background-color:\s*var\(--color-surface\)/);
  assert.match(css,/\.ca\\:p-4\s*\{\s*padding:\s*var\(--space-4\)/);
  assert.match(css,/\.ca\\:rounded-ui-md\s*\{\s*border-radius:\s*var\(--radius-md\)/);
  assert.match(css,/\.ca\\:min-h-touch\s*\{\s*min-height:\s*var\(--touch-target\)/);
  assert.match(css,/\.ca\\:tablet\\:grid[\s\S]*?@media \(width >= 720px\)/);
  assert.match(css,/\.ca\\:dark\\:bg-ui-surface[\s\S]*?data-theme/);
  assert.doesNotMatch(css,/\.ca\\:bg-red-500\s*\{/);
  assert.match(css,/\.ca\\:mt-s10\s*\{/); // real shared StatusState class, discovered by scanning
});

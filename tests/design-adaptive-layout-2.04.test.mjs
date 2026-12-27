import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import {readResponsiveRegistry} from "../scripts/design/responsive-registry.mjs";
const read = p => readFileSync(p,"utf8");
test("2.04 shared layout grid owns legacy metric tracks without local overrides", () => {
  const css = read("app/styles/components.css");
  assert.match(css,/repeat\(auto-fit, minmax\(min\(100%, var\(--layout-metric-min\)\), 1fr\)\)/);
  assert.match(css,/repeat\(auto-fit, minmax\(min\(100%, var\(--layout-card-min\)\), 1fr\)\)/);
  for(const [path,selectors] of [
    ["phase6.css",["phase6-metric-strip","phase6-metric-strip--planner"]],
    ["progress.css",["progress-summary-grid","analytics-hero-grid"]],
    ["phase9.css",["phase9-forecast-stat-grid"]],
    ["product-consistency-phase11.css",["admin-metric-grid"]],
    ["refinement-phase1-admin.css",["admin-detail-grid"]],
  ]) {
    const root=postcss.parse(read("app/styles/"+path));
    for(const name of selectors) {
      assert.ok(css.includes("."+name),name);
      root.walkRules(rule => {
        if(rule.selectors?.some(selector=>selector.trim()==="."+name)) rule.walkDecls("grid-template-columns",()=>assert.fail(path+" duplicates "+name+" tracks"));
      });
    }
  }
  assert.match(read("components/preferences/appearance-controls.tsx"),/ResponsiveFieldGroup[\s\S]*ResponsiveField/);
  assert.match(read("app/(student)/settings/page.tsx"),/<AdaptiveGrid layout="cards">/);
  assert.match(read("app/(student)/design-system-test/design-system-test.tsx"),/<AdaptiveGrid layout="metrics">/);
});
test("2.04 actual Tailwind compiler emits named responsive field group", async () => {
  const registry=readResponsiveRegistry();
  assert.ok(registry.containers["layout-row"]>0);
  const input=read("app/globals.css")+'\n@source inline("ca:@container/field-group ca:@layout-row/field-group:flex-row ca:@layout-row/field-group:items-center");';
  const {css}=await postcss([tailwind({base:process.cwd(),optimize:false})]).process(input,{from:"app/globals.css"});
  assert.ok(css.includes("@container field-group (width >= "+registry.containers["layout-row"]+"px)"));
  assert.match(css,/container-name:\s*field-group/);
  assert.match(css,/flex-direction:\s*row/);
  assert.match(read("public/licenses/shadcn-layout-MIT.txt"),/Copyright \(c\) 2023 shadcn/);
});

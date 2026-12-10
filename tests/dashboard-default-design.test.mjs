import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("Canonical Dashboard uses the approved preview design with existing live data and offline snapshot",()=>{const page=read("app/(student)/dashboard/page.tsx");const preview=read("app/(student)/dashboard-preview/page.tsx");for(const route of [page,preview]){assert.match(route,/className="dashboard-preview"/);assert.match(route,/<DashboardDesignStyles\/>/);assert.match(route,/<StudentDashboard model=\{model\}/);assert.match(route,/getDashboardPageModel\(\)/);}assert.match(page,/<OfflineSnapshot kind="dashboard" data=\{model\}/);assert.doesNotMatch(page,/robots:/);const css=read("components/dashboard/dashboard-design-styles.tsx");assert.match(css,/dashboard-a1-pulse/);assert.match(css,/@media \(max-width: 480px\)/);});

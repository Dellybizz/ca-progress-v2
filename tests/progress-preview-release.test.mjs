import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("Progress preview is the default, with sticky filters and action bar",()=>{assert.match(read("app/(student)/progress/page.tsx"),/ProgressPage model=\{model\} redesign/);const css=read("components/progress/progress-preview.module.css");assert.match(css,/\.sidebar \{ position: sticky/);assert.match(css,/progress-action-bar\) \{ position: sticky/);});
test("Manual tests use the same batched save path, without a route refresh",()=>{const client=read("components/progress/progress-tracker.tsx");assert.doesNotMatch(client,/router\.push|router\.refresh|isTestStage/);assert.match(client,/action:"set_stages"/);const hot=read("lib/data/d1/hot-screens.ts");assert.match(hot,/INSERT INTO progress_batch_guard/);assert.match(hot,/await db\.batch\(statements\)/);});
test("Tracker uses independent income-head and accounting-standard rows",()=>{const service=read("lib/progress/service.ts");assert.match(service,/getHotProgressUnits/);assert.match(service,/parentChapterId:chapter.id/);const migration=read("d1/migrations/0134_progress_manual_milestones_and_units.sql");assert.match(migration,/CREATE TABLE progress_topic_state/);assert.match(migration,/AS 29/);assert.match(migration,/AS 27/);});

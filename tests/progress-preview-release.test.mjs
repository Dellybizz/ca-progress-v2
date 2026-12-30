import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("Progress is the default bounded workspace with fixed filters and controls",()=>{assert.match(read("app/(student)/progress/page.tsx"),/ProgressPage model=\{model\} redesign/);const css=read("components/progress/progress-preview.module.css");assert.match(css,/\.sidebar \{[\s\S]*?grid-column: 1; grid-row: 1/);assert.match(css,/\.scrollBody \{[\s\S]*?overflow-y: auto/);assert.match(css,/progress-action-bar\) \{[\s\S]*?flex: 0 0 auto/);assert.match(read("app/styles/shell.css"),/data-progress-workspace[\s\S]*?height: 100dvh/);});
test("Manual tests use the same batched save path, without a route refresh",()=>{const client=read("components/progress/progress-tracker.tsx");assert.doesNotMatch(client,/router\.push|router\.refresh|isTestStage/);assert.match(client,/action:"set_stages"/);const hot=read("lib/data/d1/hot-screens.ts");assert.match(hot,/INSERT INTO progress_batch_guard/);assert.match(hot,/await db\.batch\(statements\)/);});
test("Tracker uses independent income-head and accounting-standard rows",()=>{const service=read("lib/progress/service.ts");assert.match(service,/getHotProgressUnits/);assert.match(service,/parentChapterId:chapter.id/);const migration=read("d1/migrations/0134_progress_manual_milestones_and_units.sql");assert.match(migration,/CREATE TABLE progress_topic_state/);assert.match(migration,/AS 29/);assert.match(migration,/AS 27/);});

import {dependentStages,applyStageToggle} from "../lib/progress/stage-toggle.mjs";
const complete={completed_at:"date",revision_1_at:"date",revision_2_at:"date",test_1_at:"date",test_2_at:"date"};
test("Clearing Done resets all four dependents; clearing Rev 1 or Test 1 resets only its branch",()=>{assert.deepEqual(dependentStages(complete,"completed"),["revision_1","revision_2","test_1","test_2"]);assert.deepEqual(Object.values(applyStageToggle(complete,"completed",false,"now")),[null,null,null,null,null]);assert.deepEqual(applyStageToggle(complete,"revision_1",false,"now"),{...complete,revision_1_at:null,revision_2_at:null});assert.deepEqual(applyStageToggle(complete,"test_1",false,"now"),{...complete,test_1_at:null,test_2_at:null});assert.equal(complete.test_1_at,"date");});
test("Every catalogue sub-unit is independently trackable, with leaf totals counted",()=>{const hot=read("lib/data/d1/hot-screens.ts");const range=hot.slice(hot.indexOf("export async function getHotProgressUnits"),hot.indexOf("export async function setHotProgressStage(userId"));assert.doesNotMatch(range,/t\.topic_kind='accounting_standard'/);assert.match(range,/CASE WHEN s.is_topic=1 THEN u.completed_at ELSE p.completed_at END/);const service=read("lib/progress/service.ts");assert.match(service,/units:subUnits, analytics: buildAnalytics\(summaryChapters/);const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/aria-expanded=\{open\}/);assert.match(tracker,/dialog.showModal\(\)/);assert.doesNotMatch(tracker,/clearLocked/);});

test("Overview sits in the right scroll pane and child rows share the parent stage columns",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.ok(tracker.indexOf("className={styles.sidebar}")<tracker.indexOf("className={styles.overview}"));assert.ok(tracker.indexOf("styles.scrollBody")<tracker.indexOf("className={styles.overview}"));const css=read("components/progress/progress-preview.module.css");assert.match(css,/--stage-width: min\(49%,365px\)/);assert.match(css,/\.unitList\[hidden\] \{ display: none/);assert.match(css,/@container \(max-width: 620px\)/);});

import {rollupStageState,rollupChapterStates} from "../lib/progress/rollup.mjs";
test("Expandable chapter is one full-width control without a counter or parent tracking",()=>{const tracker=read("components/progress/progress-tracker.tsx");const block=tracker.slice(tracker.indexOf("if(children.length){"),tracker.indexOf("return <ProgressLeaf",tracker.indexOf("if(children.length){")));assert.match(block,/return <div className=\{styles.disclosureHeader\}/);assert.match(block,/<button type="button" className=\{styles.chapterDisclosure\}/);assert.match(block,/aria-expanded=\{open\}/);assert.doesNotMatch(block,/progress-stage-controls|units complete|Chapter Hub|<Link/);assert.doesNotMatch(tracker,/units complete/);assert.match(tracker,/Go to Chapter Hub/);assert.match(read("components/progress/progress-preview.module.css"),/\.chapterDisclosure \{[^}]*width:100%/);});
test("Parent progress derives from all children and never from stale parent ticks",()=>{const blank={completed_at:null,revision_1_at:null,revision_2_at:null,test_1_at:null,test_2_at:null};assert.deepEqual(rollupStageState(complete,[]),complete);assert.deepEqual(rollupStageState(complete,[blank,complete]),blank);assert.deepEqual(rollupStageState(blank,[complete,complete]),complete);assert.deepEqual(rollupChapterStates([{id:"p",state:blank}],[{parentChapterId:"p",state:complete}]),[{id:"p",state:complete}]);});

test("Lavender chapter cards and inset child timeline match reference structure",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/data-expanded=\{children.length>0&&open\}/);const block=tracker.slice(tracker.indexOf("if(children.length){"),tracker.indexOf("return <ProgressLeaf",tracker.indexOf("if(children.length){")));assert.ok(block.indexOf("styles.disclosureChevron")<block.indexOf("styles.chapterNumber"));const css=read("components/progress/progress-preview.module.css");assert.match(css,/--chapter-open: #f0ecfb/);assert.match(css,/\.chapterGroup\[data-expanded=true\]/);assert.match(css,/\.unitList::before/);assert.match(css,/\.unitRow::before/);});

import {orderAccountingRows} from "../lib/progress/accounting-order.mjs";
test("Accounting order sorts AS numerically before remaining chapters without changing IDs",()=>{const parents=[{id:"intro",number:"1"},{id:"as-group",number:"4"},{id:"other",number:"11"}];const units=new Map([["as-group",[{id:"as21",number:"AS 21"},{id:"as3",number:"AS 3"},{id:"as1",number:"AS 1"}]]]);assert.deepEqual(orderAccountingRows(parents,units).map(row=>row.id),["as1","as3","as21","intro","other"]);});
test("All units default expanded and link to independently scoped hubs",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/new Set\(\(model.units\?\?\[\]\)/);assert.match(tracker,/\/units\/\$\{encodeURIComponent\(chapter.id\)\}/);assert.match(tracker,/AS number/);const service=read("lib/chapter-hub/unit-service.ts");assert.match(service,/assertUnitScope/);assert.match(service,/progress_topic_state WHERE user_id=\?1 AND topic_id=\?2/);const migration=read("d1/migrations/0135_unit_hub_workspaces.sql");assert.match(migration,/PRIMARY KEY\(user_id,topic_id\)/);});

test("Outer chapter cards remain compact without changing unit tracking",()=>{const css=read("components/progress/progress-preview.module.css");assert.match(css,/\.workspace \.chapterGroup > \.parentRow \{ padding: var\(--size-6\) var\(--size-10\)/);assert.match(css,/\.chapterDisclosure \{[^}]*min-height: 38px/);assert.match(css,/\.workspace \.parentRow \.rowHeading h3 b \{[^}]*min-height: 26px/);});

test("Chapter Hub links are available only on trackable rows",()=>{const tracker=read("components/progress/progress-tracker.tsx");const start=tracker.indexOf("function renderRow(");const parent=tracker.slice(start,tracker.indexOf("return <ProgressLeaf",start));assert.doesNotMatch(parent,/<Link|Go to Chapter Hub/);const leaf=tracker.slice(tracker.indexOf("const ProgressLeaf"),tracker.indexOf("export function ProgressTracker"));assert.match(leaf,/Go to Chapter Hub/);assert.match(leaf,/chapter.parentChapterId\?`\/chapters\//);});

import {subjectTitleMotion} from "../lib/progress/subject-title-motion.mjs";
test("Subject header transitions in and pushes the preceding subject upward",()=>{
 const geometry=(a,b,c,d)=>[{top:a,bottom:b},{top:c,bottom:d}];
 assert.deepEqual(subjectTitleMotion([]),[{opacity:1,offset:0}]);
 let result=subjectTitleMotion(geometry(100,500,520,800));assert.equal(result[0].opacity,1);assert.equal(result[1].opacity,0);
 result=subjectTitleMotion(geometry(14,400,420,700));assert.equal(result[0].opacity,.5);assert.equal(result[1].opacity,.5);assert.equal(result[1].offset,6);
 result=subjectTitleMotion(geometry(-200,-6,14,400));assert.equal(result[0].opacity,0);assert.equal(result[1].opacity,.5);assert.equal(result[1].offset,-6);assert.equal(result[2].opacity,.5);assert.equal(result[2].offset,6);
 result=subjectTitleMotion(geometry(-400,-200,-180,14));assert.equal(result[2].opacity,.5);assert.equal(result[0].opacity,.5);
 result=subjectTitleMotion(geometry(-200,-6,14,400),28,true);assert.equal(result[1].opacity,1);assert.equal(result[2].opacity,0);assert.ok(result.every(layer=>layer.offset===0));
});
test("Subject title follows the bounded scroll pane without affecting progress controls",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/ref=\{titleTrack\}/);assert.match(tracker,/ref=\{scrollPane\}/);assert.match(tracker,/requestAnimationFrame\(paint\)/);assert.match(tracker,/pane.addEventListener\("scroll",schedule,\{passive:true\}\)/);assert.match(tracker,/ResizeObserver\(schedule\)/);assert.match(tracker,/observeMotionMode\(document,schedule\)/);assert.match(read("components/progress/progress-preview.module.css"),/\.trackerTitle \.subjectTitleTrack \{[^}]*overflow:hidden/);});

import {trackableRows,summarizeTrackedRows} from "../lib/progress/tracked-rows.mjs";
test("Every unit counts once, parent heading never counts, and totals use selected subject and group",()=>{
 const blank={completed_at:null,revision_1_at:null,revision_2_at:null,test_1_at:null,test_2_at:null};
 const row=(id,subjectId,groupCode,state,parentChapterId)=>({id,subjectId,groupCode,state,parentChapterId});
 const parents=[row("p","accounts","g1",complete),row("standalone","accounts","g1",complete),row("tax","tax","g1",blank),row("audit","audit","g2",complete)];
 const units=[row("u1","accounts","g1",complete,"p"),row("u2","accounts","g1",blank,"p"),row("u3","accounts","g1",{...blank,completed_at:"date"},"p")];
 const tracked=trackableRows(parents,units);
 assert.deepEqual(tracked.map(row=>row.id),["standalone","tax","audit","u1","u2","u3"]);
 assert.deepEqual(summarizeTrackedRows(tracked),{total:6,completed:4,revision1:3,test1:3});
 assert.deepEqual(summarizeTrackedRows(tracked,"accounts"),{total:4,completed:3,revision1:2,test1:2});
 assert.deepEqual(summarizeTrackedRows(tracked,"all","g1"),{total:5,completed:3,revision1:2,test1:2});
 assert.deepEqual(summarizeTrackedRows(tracked,"audit","g1"),{total:0,completed:0,revision1:0,test1:0});
 assert.equal(trackableRows(parents,units.concat(units[0])).length,6);
});
test("Overview follows academic filters, not search or completion filters; dashboard uses unit totals",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/summarizeTrackedRows\(tracked,subject,group\)/);assert.match(tracker,/overview\.completed/);assert.match(tracker,/overview\.total/);assert.match(tracker,/overview\.revision1/);assert.match(tracker,/overview\.test1/);assert.match(tracker,/visibleUnitsByParent/);assert.doesNotMatch(tracker,/visibleCount/);const service=read("lib/progress/service.ts");assert.match(service,/summaryChapters=trackableRows\(chapters,subUnits\)/);assert.match(service,/statesForTrackedChapters\(subject.chapterIds,statesByChapter,unitStates\)/);assert.match(service,/chapterCount: subjectStates.length/);});

test("Reference filters use a compact collapsible panel with immediate selection",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/applyFilters\(\{subject:item.id\}\)/);assert.match(tracker,/applyFilters\(\{query:event.target.value\}\)/);assert.doesNotMatch(tracker,/draftFilters|commitFilters|resetFilters/);assert.match(tracker,/onClick=\{closeFilters\}/);assert.doesNotMatch(tracker,/Current profile attempt|styles.filterAttempt/);assert.match(tracker,/filterGroupGrid/);assert.match(tracker,/filterSubjectGrid/);assert.doesNotMatch(tracker,/Apply Filters|styles.filterFooter/);const css=read("components/progress/progress-preview.module.css");assert.match(css,/\.filterSubjectGrid \{ grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);assert.match(css,/\.filterGroupGrid \{ grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);assert.match(css,/\.workspace\[data-filters-open=false\] \.sidebar/);assert.match(tracker,/inert=\{!filtersOpen\}/);assert.match(css,/\.filterBody \{[^}]*overflow-y:auto/);});

test("Responsive filter visibility shares the resource rail viewport contract without setting state during an effect",()=>{
 const tracker=read("components/progress/progress-tracker.tsx");
 const resources=read("app/(student)/resources-preview/resources-preview.tsx");
 const shared=read("lib/design/filter-rail-viewport.ts");
 assert.match(tracker,/useSyncExternalStore\(subscribeFilterViewport,filterViewportIsMobile,filterViewportServerSnapshot\)/);
 assert.match(tracker,/const filterRailDesktop=useFilterRailDesktop\(\)/);
 assert.match(tracker,/const previewDesktop=demo\?\.fitted \|\| filterRailDesktop/);
 assert.match(tracker,/const filtersOpen=preview\?filterRailOpen\(previewDesktop,previewDesktopVisibility,previewMobileVisibility\):filterVisibility\?\?!legacyMobileFilters/);
 assert.match(resources,/const desktop = useFilterRailDesktop\(\)/);
 assert.match(resources,/filterRailOpen\(desktop, sidebarDesktop, sidebarMobile\)/);
 assert.match(shared,/window.matchMedia\(viewportAtLeast\("desktop"\)\)/);
 assert.match(shared,/const serverSnapshot = \(\) => false/);
 assert.match(shared,/useSyncExternalStore\(subscribeDesktop, desktopSnapshot, serverSnapshot\)/);
 assert.match(shared,/media.addEventListener\("change", listener\)/);
 assert.match(shared,/desktop \? desktopOverride \?\? true : mobileOverride \?\? false/);
 assert.doesNotMatch(tracker,/useEffect\(\(\)=>\{if\(redesign&&window.matchMedia/);
});

test("Overview distinguishes canonical chapter count from trackable unit totals",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/overviewChapterCount=parentRows\.filter\(row=>\(subject==="all"\|\|row\.subjectId===subject\)&&\(group==="all"\|\|row\.groupCode===group\)\)\.length/);assert.match(tracker,/<h2>Completion <small>· \{overviewScope\} \(\{overviewChapterCount\}/);assert.match(tracker,/overview\.total===1\?"unit":"units"/);assert.match(tracker,/overview\.revision1===1\?"unit":"units"/);assert.match(tracker,/overview\.test1===1\?"unit":"units"/);});

test("Filter toggle remains in the collapsed rail and animates the grid without hiding the sidebar",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/name="panel-left"/);assert.match(tracker,/onClick=\{\(\)=>setFiltersOpen\(!filtersOpen\)\}/);assert.match(tracker,/aria-expanded=\{filtersOpen\}/);assert.doesNotMatch(tracker,/<aside[^>]*hidden=/);const css=read("components/progress/progress-preview.module.css");assert.match(css,/grid-template-columns:44px minmax\(0,1fr\)/);assert.match(css,/transition:grid-template-columns var\(--motion-expand\)/);assert.match(css,/prefers-reduced-motion:reduce/);});

test("Search stays in the fixed tracker toolbar when the sidebar contracts",()=>{const tracker=read("components/progress/progress-tracker.tsx");const sidebar=tracker.slice(tracker.indexOf("<aside className={styles.sidebar}"),tracker.indexOf("</aside>"));assert.doesNotMatch(sidebar,/Search chapters|toolbarSearch/);const toolbar=tracker.slice(tracker.indexOf('<div className="progress-action-bar">'),tracker.indexOf('<div ref={scrollPane}'));assert.match(toolbar,/styles.toolbarSearch/);assert.match(toolbar,/applyFilters\(\{query:event.target.value\}\)/);assert.doesNotMatch(toolbar,/visibleCount|aria-live="polite"/);assert.match(toolbar,/ref=\{titleTrack\}/);});

test("Completion overview follows green reference without changing counts",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/styles.overviewBook/);assert.match(tracker,/styles.overviewMeasure/);assert.match(tracker,/name="refresh"/);assert.match(tracker,/value=\{overview.completed\} max=\{Math.max\(1,overview.total\)\}/);const css=read("components/progress/progress-preview.module.css");assert.match(css,/--overview-bg:#f3faf5/);assert.match(css,/--overview-accent:#348b45/);assert.match(css,/\.overview \[data-slot="progress"\][^}]*--progress-color:var\(--overview-accent\)/);assert.match(css,/\.overview dl svg/);});

test("Filter labels use concise AS number and Completion terminology",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/value:"as-number",label:"AS number"/);assert.match(tracker,/label="Completion"/);assert.doesNotMatch(tracker,/AS number first|First completion/);});

test("Progress filters use custom keyboard accessible listboxes with an internal focus ring",()=>{const tracker=read("components/progress/progress-tracker.tsx");assert.match(tracker,/role="combobox"/);assert.match(tracker,/role="listbox"/);assert.match(tracker,/role="option"/);assert.match(tracker,/aria-activedescendant/);assert.match(tracker,/case "Escape"/);assert.match(tracker,/case "ArrowDown"/);assert.match(tracker,/name="check"/);assert.match(tracker,/onChange=\{value=>applyFilters\(\{accountingOrder:value\}\)\}/);assert.match(tracker,/onChange=\{value=>applyFilters\(\{completion:value\}\)\}/);assert.doesNotMatch(tracker,/<select value=\{accountingOrder\}/);const css=read("components/progress/progress-preview.module.css");assert.match(css,/\.filterSelectTrigger:focus-visible \{[^}]*box-shadow:inset 0 0 0 1px/);assert.match(css,/\.filterSelectMenu\[hidden\] \{ display:none/);assert.match(css,/\.filterSelectMenu li\[aria-selected=true\]/);});

test("Native Progress switches academic levels while protecting profile-scoped edits", () => {
  const page = read("app/(student)/progress/page.tsx");
  const service = read("lib/progress/service.ts");
  const tracker = read("components/progress/progress-tracker.tsx");
  assert.match(page, /getProgressPageModel\(null, isCALevel\(level\) \? level : null\)/);
  assert.match(page, /!browsing && <OfflineSnapshot/);
  assert.match(service, /readOnly = level !== context.selection.level/);
  assert.match(service, /\? \{ level, group: "all" \}/);
  assert.match(tracker, /if \(readOnly\) return;/);
  assert.match(tracker, /aria-label="CA level"/);
  assert.match(tracker, /"quantitative aptitude": "QA"/);
  assert.match(tracker, /"advanced financial management": "AFM"/);
  assert.match(tracker, /"business economics": "Eco"/);
});

"use client";
import { DismissableLayer } from "@radix-ui/react-dismissable-layer";

import { viewportAtMost } from "@/lib/design/responsive";
import { filterRailOpen, useFilterRailDesktop } from "@/lib/design/filter-rail-viewport";
import Link from "next/link";
import { memo, useCallback, useEffect, useLayoutEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { dependentStages, applyStageToggle } from "@/lib/progress/stage-toggle.mjs";
import { trackableRows, summarizeTrackedRows } from "@/lib/progress/tracked-rows.mjs";
import { groupWorkspaceRows } from "@/lib/progress/group-workspace-rows.mjs";
import { orderAccountingRows } from "@/lib/progress/accounting-order.mjs";
import styles from "./progress-preview.module.css";
import { motionMode, observeMotionMode } from "@/lib/design/motion-policy.mjs";
import { subjectTitleMotion } from "@/lib/progress/subject-title-motion.mjs";
import { Icon } from "@/components/ui/icon";
import { ProgressTrack } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CollectionFilterSheet, FilterChoice, FilterRailToggle, FilterReveal } from "@/components/ui/collection-controls";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusState } from "@/components/ui/status-state";
import type { ProgressChapter, ProgressReadyModel, ProgressStage, ProgressState } from "@/lib/progress/types";

const STAGES: Array<{ key: ProgressStage; label: string; short: string }> = [
  { key: "completed", label: "First Completion", short: "Done" },
  { key: "revision_1", label: "Revision 1", short: "Rev. 1" },
  { key: "revision_2", label: "Revision 2", short: "Rev. 2" },
  { key: "test_1", label: "Test 1", short: "Test 1" },
  { key: "test_2", label: "Test 2", short: "Test 2" },
];

const PROGRESS_SYNC_EVENT = "ca-progress:chapter-sync";
function readSyncedProgress(chapterId:string):ProgressState|null{
  if(typeof window==="undefined")return null;
  try{const value=sessionStorage.getItem(`ca-progress:chapter:${chapterId}`);return value?JSON.parse(value) as ProgressState:null;}catch{return null;}
}
function writeSyncedProgress(chapterId:string,state:ProgressState){
  try{sessionStorage.setItem(`ca-progress:chapter:${chapterId}`,JSON.stringify(state));window.dispatchEvent(new CustomEvent(PROGRESS_SYNC_EVENT,{detail:{chapterId,state}}));}catch{}
}

const fieldForStage: Record<ProgressStage, keyof ProgressState> = {
  completed: "completed_at",
  revision_1: "revision_1_at",
  revision_2: "revision_2_at",
  test_1: "test_1_at",
  test_2: "test_2_at",
};

function stageEnabled(state: ProgressState, stage: ProgressStage) {
  return Boolean(state[fieldForStage[stage]]);
}

function stageLocked(state: ProgressState, stage: ProgressStage) {
  if (stage === "revision_1" || stage === "test_1") return !state.completed_at;
  if (stage === "revision_2") return !state.revision_1_at;
  if (stage === "test_2") return !state.test_1_at;
  return false;
}

function optimisticState(state: ProgressState, stage: ProgressStage, enabled: boolean): ProgressState {
  return applyStageToggle(state,stage,enabled,new Date().toISOString());
}

const SUBJECT_SHORT_NAMES: Record<string, string> = {
  accounting: "Accounts",
  "advanced accounting": "Accounts",
  "business laws": "Law",
  "corporate and other laws": "Law",
  "quantitative aptitude": "QA",
  "business economics": "Eco",
  taxation: "Tax",
  "cost and management accounting": "Cost",
  "auditing and ethics": "Audit",
  "financial management and strategic management": "FM & SM",
  "financial reporting": "FR",
  "advanced financial management": "AFM",
  "advanced auditing assurance and professional ethics": "Audit",
  "direct tax laws and international taxation": "DT",
  "indirect tax laws": "IDT",
  "integrated business solutions": "IBS",
};

const PROGRESS_LEVELS = [
  ["foundation", "Foundation"],
  ["intermediate", "Inter"],
  ["final", "Final"],
] as const;

function shortSubjectTitle(title: string) {
  const key = title.toLowerCase().replace(/[,:]/g, "").replace(/&/g, "and").replace(/\s+/g, " ").trim();
  return SUBJECT_SHORT_NAMES[key] ?? title;
}

function sectionTitle(subjectTitle: string, sectionKey: string | null) {
  if (!sectionKey) return null;
  const key = sectionKey.toLocaleLowerCase().replaceAll("_", "-");
  if (subjectTitle === "Taxation") {
    if (/gst|goods|indirect/.test(key)) return "Goods and Service Tax (IDT)";
    if (/income|direct/.test(key)) return "Income Tax (DT)";
  }
  if (subjectTitle === "Financial Management and Strategic Management") {
    if (/strategic|strategy/.test(key)) return "Strategic Management";
    if (/financial|finance/.test(key)) return "Financial Management";
  }
  return null;
}

const FILTER_MOBILE_QUERY = viewportAtMost("fit-760");
function subscribeFilterViewport(notify:()=>void){
  const media=window.matchMedia(FILTER_MOBILE_QUERY);
  media.addEventListener("change",notify);
  return ()=>media.removeEventListener("change",notify);
}
function filterViewportIsMobile(){return window.matchMedia(FILTER_MOBILE_QUERY).matches;}
function filterViewportServerSnapshot(){return false;}

type FilterOption<T extends string> = { value:T; label:string };
export function FilterDropdown<T extends string>({label,value,options,onChange}:{label:string;value:T;options:readonly FilterOption<T>[];onChange:(value:T)=>void}){
  const id=useId();
  const root=useRef<HTMLDivElement>(null);
  const [open,setOpen]=useState(false);
  const [active,setActive]=useState(0);
  const selected=Math.max(0,options.findIndex(option=>option.value===value));
  function show(index=selected){setActive(index);setOpen(true);}
  function choose(index:number){const option=options[index];if(option)onChange(option.value);setOpen(false);}
  return <div ref={root} className={styles.filterSelect} data-open={open}>
    <button type="button" role="combobox" className={styles.filterSelectTrigger}
      aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open?id:undefined}
      aria-activedescendant={open?`${id}-${active}`:undefined}
      onClick={()=>open?setOpen(false):show()}
      onKeyDown={event=>{
        if(event.defaultPrevented)return;
        switch(event.key){
          case "ArrowDown": case "ArrowUp":
            event.preventDefault();
            if(!open)show();else setActive(index=>Math.max(0,Math.min(options.length-1,index+(event.key==="ArrowDown"?1:-1))));
            break;
          case "Home": case "End":
            event.preventDefault();show(event.key==="Home"?0:options.length-1);break;
          case "Enter": case " ":
            event.preventDefault();if(open)choose(active);else show();break;
          case "Escape":
            if(open){event.preventDefault();event.stopPropagation();setOpen(false);}break;
          case "Tab":
            setOpen(false);break;
        }
      }}>
      <span>{options[selected]?.label}</span><Icon name="chevron" size={15}/>
    </button>
    {open?<DismissableLayer asChild
      onEscapeKeyDown={event=>{event.preventDefault();setOpen(false);}}
      onInteractOutside={event=>{if(event.target instanceof Node&&root.current?.contains(event.target))event.preventDefault();}}
      onDismiss={()=>setOpen(false)}><ul id={id} role="listbox" aria-label={label} className={styles.filterSelectMenu}>
      {options.map((option,index)=><li key={option.value} id={`${id}-${index}`} role="option" aria-selected={option.value===value} data-active={index===active}
        onPointerMove={()=>setActive(index)} onPointerDown={event=>event.preventDefault()} onClick={()=>choose(index)}>
        <span>{option.label}</span>{option.value===value&&<Icon name="check" size={17}/>}
      </li>)}
    </ul></DismissableLayer>:null}
  </div>;
}

function searchableTitle(chapter:ProgressChapter) {
  return `${chapter.number} ${chapter.title} ${chapter.subjectTitle}`.toLocaleLowerCase();
}

const ProgressLeaf=memo(function ProgressLeaf({chapter,isUnit,saving,onToggle}:{
  chapter:ProgressChapter;
  isUnit:boolean;
  saving:boolean;
  onToggle:(chapter:ProgressChapter,stage:ProgressStage)=>void;
}){
    return <article className={`progress-chapter-card ${isUnit?styles.unitRow:styles.parentRow}`} data-canonical-chapter-id={chapter.parentChapterId??chapter.id}>
      <div className={`progress-chapter-heading ${styles.rowHeading}`}>
        <div className={styles.nameLine}>
          <h3><b>{chapter.number}</b><span>{chapter.title}</span></h3>
        </div>
        <div className={styles.rowMeta}>
          <Link className={styles.hubLink} href={chapter.parentChapterId?`/chapters/${encodeURIComponent(chapter.parentChapterId)}/units/${encodeURIComponent(chapter.id)}`:`/chapters/${encodeURIComponent(chapter.id)}`}>Go to Chapter Hub <Icon name="arrow" size={11}/></Link>
        </div>
      </div>
      <div className="progress-stage-controls" role="group" aria-label={`${chapter.title} stages`}>
        {STAGES.map(stage=>{const active=stageEnabled(chapter.state,stage.key);const locked=saving||(!active&&stageLocked(chapter.state,stage.key));return <button key={stage.key} type="button" className={active?"is-active":""} disabled={locked} onClick={()=>onToggle(chapter,stage.key)} title={locked?"Complete the required earlier stage first.":`${active?"Clear":"Mark"} ${stage.label}`} aria-pressed={active} aria-label={`${stage.label}${active?", completed":""}`}><span>{stage.short}</span>{locked?<Icon name="lock" size={12}/>:active?<Icon name="check" size={12}/>:null}</button>;})}
      </div>
    </article>;
});

export function ProgressTracker({
  model,
  subjectLocked = false,
  initialChapterId,
  redesign = false,
  preview = false,
  demo,
}: {
  model: ProgressReadyModel;
  subjectLocked?: boolean;
  initialChapterId?: string;
  redesign?: boolean;
  preview?: boolean;
  demo?: { onSave: (rows: ProgressChapter[]) => void; fitted?: boolean };
}) {
  const initialChapter = initialChapterId ? model.chapters.find((chapter) => chapter.id === initialChapterId) ?? model.units?.find(unit=>unit.id===initialChapterId) ?? null : null;
  const [chapters, setChapters] = useState(()=>[...model.chapters,...(model.units??[])]);
  const [savedChapters, setSavedChapters] = useState(()=>[...model.chapters,...(model.units??[])]);
  const [expanded,setExpanded]=useState<Set<string>>(()=>new Set((model.units??[]).flatMap(unit=>unit.parentChapterId?[unit.parentChapterId]:[])));
  const [accountingOrder,setAccountingOrder]=useState<"syllabus"|"as-number">("syllabus");
  const [reset,setReset]=useState<{chapterId:string;stage:ProgressStage}|null>(null);
  const resetDialog=useRef<HTMLDialogElement>(null);
  const scrollPane=useRef<HTMLDivElement>(null);
  const titleTrack=useRef<HTMLHeadingElement>(null);
  const filterToggleRef=useRef<HTMLButtonElement>(null);
  useEffect(()=>{const dialog=resetDialog.current;if(reset&&dialog&&!dialog.open)dialog.showModal();else if(!reset&&dialog?.open)dialog.close();},[reset]);
  const [query, setQuery] = useState(initialChapter ? `${initialChapter.number} ${initialChapter.title}` : "");
  const [subject, setSubject] = useState(subjectLocked && model.chapters[0] ? model.chapters[0].subjectId : "all");
  const [group, setGroup] = useState("all");
  const [completion, setCompletion] = useState("all");
  const legacyMobileFilters=useSyncExternalStore(subscribeFilterViewport,filterViewportIsMobile,filterViewportServerSnapshot);
  const filterRailDesktop=useFilterRailDesktop();
  const previewDesktop=demo?.fitted || filterRailDesktop;
  const [previewDesktopVisibility,setPreviewDesktopVisibility]=useState<boolean>();
  const [previewMobileVisibility,setPreviewMobileVisibility]=useState<boolean>();
  const [filterVisibility,setLegacyFiltersOpen]=useState<boolean|null>(null);
  const filtersOpen=preview?filterRailOpen(previewDesktop,previewDesktopVisibility,previewMobileVisibility):filterVisibility??!legacyMobileFilters;
  function setFiltersOpen(open:boolean){
    if(!preview)setLegacyFiltersOpen(open);
    else if(previewDesktop)setPreviewDesktopVisibility(open);
    else setPreviewMobileVisibility(open);
  }
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(()=>{
    if (redesign || demo) return;
    const apply=()=>{setChapters((items)=>items.map((item)=>{const state=readSyncedProgress(item.id);return state?{...item,state}:item;}));setSavedChapters((items)=>items.map((item)=>{const state=readSyncedProgress(item.id);return state?{...item,state}:item;}));};
    apply();window.addEventListener(PROGRESS_SYNC_EVENT,apply);return()=>window.removeEventListener(PROGRESS_SYNC_EVENT,apply);
  },[redesign,demo]);

  const savedById = useMemo(()=>new Map(savedChapters.map(chapter=>[chapter.id,chapter])),[savedChapters]);
  const dirty = useMemo(() => chapters.some((chapter) => {
    const saved=savedById.get(chapter.id);
    return !saved || STAGES.some(stage=>stageEnabled(saved.state,stage.key)!==stageEnabled(chapter.state,stage.key));
  }), [chapters,savedById]);
  useLayoutEffect(()=>{
    if(demo)return;
    if(!dirty)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="Unsaved progress changes";};
    window.addEventListener("beforeunload",warn);
    return()=>window.removeEventListener("beforeunload",warn);
  },[dirty,demo]);

  const subjects = useMemo(() => {
    const map = new Map<string, { id: string; title: string }>();
    chapters.forEach((chapter) => map.set(chapter.subjectId, { id: chapter.subjectId, title: chapter.subjectTitle }));
    return [...map.values()];
  }, [chapters]);
  const groups = useMemo(
    () => [...new Map(chapters.map((chapter) => [chapter.groupCode, { code: chapter.groupCode, name: chapter.groupName }])).values()],
    [chapters],
  );
  const parentRows=useMemo(()=>chapters.filter(chapter=>!chapter.parentChapterId),[chapters]);
  const tracked=useMemo(()=>trackableRows(savedChapters.filter(chapter=>!chapter.parentChapterId),savedChapters.filter(chapter=>Boolean(chapter.parentChapterId))),[savedChapters]);
  const overview=useMemo(()=>summarizeTrackedRows(tracked,subject,group),[tracked,subject,group]);
  const unitsByParent=useMemo(()=>{const map=new Map<string,ProgressChapter[]>();for(const chapter of chapters){if(!chapter.parentChapterId)continue;const list=map.get(chapter.parentChapterId)??[];list.push(chapter);map.set(chapter.parentChapterId,list);}return map;},[chapters]);
  const completedIds = useMemo(() => new Set(tracked.filter((chapter) => chapter.state.completed_at).map((chapter) => chapter.id)), [tracked]);
  const q=query.trim().toLocaleLowerCase();
  const {grouped,visibleUnitsByParent,hasResults}=useMemo(()=>{
    const matches=(chapter:ProgressChapter)=>searchableTitle(chapter).includes(q);
    const passesCompletion=(chapter:ProgressChapter)=>completion==="all"||completedIds.has(chapter.id)===(completion==="done");
    const visibleUnitsByParent=new Map<string,ProgressChapter[]>();
    const filtered = parentRows.filter((chapter) => {
      if (subject !== "all" && chapter.subjectId !== subject) return false;
      if (group !== "all" && chapter.groupCode !== group) return false;
      const units=unitsByParent.get(chapter.id)??[];
      if(!units.length)return passesCompletion(chapter)&&(!q||matches(chapter));
      const visible=units.filter(unit=>passesCompletion(unit)&&(!q||matches(chapter)||matches(unit)));
      if(!visible.length)return false;
      visibleUnitsByParent.set(chapter.id,visible);
      return true;
    });
    return {grouped:groupWorkspaceRows(filtered,sectionTitle),visibleUnitsByParent,hasResults:filtered.length>0};
  },[parentRows,unitsByParent,subject,group,completion,completedIds,q]);
  const accountingAvailable=parentRows.some(row=>row.subjectTitle==="Advanced Accounting"&&(subject==="all"||subject===row.subjectId)&&(group==="all"||group===row.groupCode));

  const subjectSignature=JSON.stringify(grouped.map(item=>item.title));
  useEffect(()=>{
    const pane=scrollPane.current,track=titleTrack.current;
    if(!redesign||!pane||!track)return;
    const sections=Array.from(pane.querySelectorAll<HTMLElement>("[data-progress-subject]"));
    const headings=sections.map(section=>section.querySelector<HTMLElement>("[data-progress-subject-heading]"));
    const labels=Array.from(track.querySelectorAll<HTMLElement>("[data-title-layer]"));
    let frame=0;
    const paint=()=>{
      frame=0;
      const edge=pane.getBoundingClientRect().top;
      const geometry=sections.map((section,index)=>({
        top:(headings[index]??section).getBoundingClientRect().top-edge,
        bottom:section.getBoundingClientRect().bottom-edge,
      }));
      const values=subjectTitleMotion(geometry,28,motionMode(document)!=="full");
      labels.forEach((label,index)=>{
        const value=values[index]??{opacity:0,offset:0};
        label.style.opacity=String(value.opacity);
        label.style.transform=`translateY(${value.offset}px)`;
      });
    };
    const schedule=()=>{if(!frame)frame=window.requestAnimationFrame(paint);};
    const resize=new ResizeObserver(schedule);
    resize.observe(pane);sections.forEach(section=>resize.observe(section));
    pane.addEventListener("scroll",schedule,{passive:true});
    const releaseMotion=observeMotionMode(document,schedule);
    schedule();
    return()=>{pane.removeEventListener("scroll",schedule);releaseMotion();resize.disconnect();if(frame)window.cancelAnimationFrame(frame);};
  },[redesign,subjectSignature]);

  const applyToggle=useCallback((chapterId:string,stage:ProgressStage,enabled:boolean)=>{
    setSaveState("idle");setMessage(null);
    setChapters(items=>items.map(item=>item.id===chapterId?{...item,state:optimisticState(item.state,stage,enabled)}:item));
  },[]);
  const saving=saveState==="saving";
  const levelBrowser = model.levelBrowser;
  const readOnly = Boolean(levelBrowser?.readOnly);
  const mutate=useCallback((chapter: ProgressChapter, stage: ProgressStage) => {
    if(saving || readOnly)return;
    const enabled = !stageEnabled(chapter.state, stage);
    if(enabled&&stageLocked(chapter.state,stage))return;
    if(!enabled&&dependentStages(chapter.state,stage).length){setReset({chapterId:chapter.id,stage});return;}
    applyToggle(chapter.id,stage,enabled);
  },[applyToggle,saving,readOnly]);
  const resetRow=reset?chapters.find(chapter=>chapter.id===reset.chapterId):null;
  const resetStages=reset&&resetRow?dependentStages(resetRow.state,reset.stage):[];
  function toggleExpanded(id:string){setExpanded(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;});}

  async function saveChanges(){
    if (readOnly) return;
    const changes:{chapterId:string;stage:ProgressStage;enabled:boolean}[]=[];
    for(const chapter of chapters){
      const saved=savedById.get(chapter.id);
      if(!saved)continue;
      for(const stage of STAGES){
        const enabled=stageEnabled(chapter.state,stage.key);
        if(enabled!==stageEnabled(saved.state,stage.key))changes.push({chapterId:chapter.id,stage:stage.key,enabled});
      }
    }
    if(!changes.length)return;
    if(demo){setSavedChapters(chapters);setSaveState("saved");demo.onSave(chapters);return;}
    setSaveState("saving");setMessage(null);
    try{
      const response=await fetch("/api/v1/progress",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"set_stages",changes})});
      const payload=await response.json() as {states?:Array<{chapter_id:string;state:ProgressState;saved_at:string}>;error?:string};
      if(!response.ok)throw new Error(payload.error||"Progress could not be saved.");
      const states=new Map((payload.states??[]).map((row)=>[row.chapter_id,row]));
      if(changes.some(change=>!states.has(change.chapterId)))throw new Error("Incomplete save response. Retry your changes.");
      const committed=chapters.map((chapter)=>{const row=states.get(chapter.id);return row?{...chapter,state:row.state,updatedAt:row.saved_at}:chapter;});
      for(const chapter of committed)if(states.has(chapter.id))writeSyncedProgress(chapter.id,chapter.state);setChapters(committed);setSavedChapters(committed);setSaveState("saved");setMessage("All changes saved.");
    }catch(error){setSaveState("error");setMessage(error instanceof Error?error.message:"Progress could not be saved.");}
  }
  function discardChanges(){setChapters(savedChapters);setSaveState("idle");setMessage(null);}
  function exportRows(){
    return [...new Set(parentRows.map(row=>row.subjectId))].flatMap(id=>visibleRows(parentRows.filter(row=>row.subjectId===id))).flatMap(chapter=>unitsByParent.get(chapter.id)??[chapter]).map((chapter)=>({Subject:shortSubjectTitle(chapter.subjectTitle),Chapter:`${chapter.parentChapterId?"↳ ":""}${chapter.number}${chapter.number.startsWith("AS ")?" — ":". "}${chapter.title}`,Done:chapter.state.completed_at?.slice(0,10)??"",["Rev. 1"]:chapter.state.revision_1_at?.slice(0,10)??"",["Rev. 2"]:chapter.state.revision_2_at?.slice(0,10)??"",["Test 1"]:chapter.state.test_1_at?.slice(0,10)??"",["Test 2"]:chapter.state.test_2_at?.slice(0,10)??""}));
  }
  function excelEscape(value:string){return value.replace(/[&<>"]/g,(character)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[character]??character));}
  function downloadExcel(){
    const rows=exportRows();
    const stageKeys=["Done","Rev. 1","Rev. 2","Test 1","Test 2"] as const;
    const report=`<!doctype html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><style>
      body{font-family:Arial,sans-serif;color:#111827}.title{font-size:22px;font-weight:700;color:#3325a8}.meta{color:#667085;font-size:11px;margin-bottom:16px}
      table{border-collapse:collapse;table-layout:fixed;width:100%}th{background:#5b50d8;color:#fff;font-weight:700;text-align:left}th,td{border:1px solid #d8dbe8;padding:7px 9px;vertical-align:middle}
      col.subject{width:150px}col.chapter{width:340px}col.date{width:92px}tbody tr:nth-child(even) td{background:#f8f9fc}
    </style></head><body>
    <div class="title">CA Progress Report</div><div class="meta">Generated ${excelEscape(new Date().toLocaleString("en-IN"))} · ${rows.length} tracked items</div>
    <table><colgroup><col class="subject"><col class="chapter">${stageKeys.map(()=>'<col class="date">').join("")}</colgroup><thead><tr><th>Subject</th><th>Chapter</th>${stageKeys.map((stage)=>`<th>${stage}</th>`).join("")}</tr></thead><tbody>${rows.map((row)=>`<tr><td>${excelEscape(row.Subject)}</td><td>${excelEscape(row.Chapter)}</td>${stageKeys.map((stage)=>`<td>${excelEscape(row[stage])}</td>`).join("")}</tr>`).join("")}</tbody></table>
    </body></html>`;
    const url=URL.createObjectURL(new Blob(["\ufeff",report],{type:"application/vnd.ms-excel;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download="ca-progress-report.xls";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0);
  }

  const overviewChapterCount=parentRows.filter(row=>(subject==="all"||row.subjectId===subject)&&(group==="all"||row.groupCode===group)).length;
  const scopedTracked=preview?tracked.filter(row=>(subject==="all"||row.subjectId===subject)&&(group==="all"||row.groupCode===group)):[];
  const metrics=preview?STAGES.map(stage=>({key:stage.key,label:stage.label,short:stage.short,count:stage.key==="completed"?overview.completed:scopedTracked.filter(row=>stageEnabled(row.state,stage.key)).length})):[];
  const firstPercent=overview.total?Math.round(overview.completed/overview.total*100):0;
  const overviewScope=subject==="all"?(group==="all"?"All subjects":groups.find(item=>item.code===group)?.name??"Selected group"):shortSubjectTitle(subjects.find(item=>item.id===subject)?.title??"Selected subject");

  const groupFilter = !subjectLocked && groups.length > 1 ? <nav className="progress-group-tabs" aria-label="Group"><button type="button" aria-pressed={group === "all"} className={group === "all" ? "is-active" : ""} onClick={() => setGroup("all")}>{preview?"Both":"Both groups"}</button>{groups.map((item) => <button type="button" key={item.code} aria-pressed={group === item.code} className={group === item.code ? "is-active" : ""} onClick={() => { setGroup(item.code); setSubject("all"); }}>{item.name}</button>)}</nav> : null;
  const subjectFilter = !subjectLocked ? <nav className="progress-subject-tabs" aria-label="Subject"><span>Subjects</span><button type="button" aria-pressed={subject === "all"} className={subject === "all" ? "is-active" : ""} onClick={() => setSubject("all")}>All subjects</button>{subjects.filter((item) => group === "all" || chapters.some((chapter) => chapter.subjectId === item.id && chapter.groupCode === group)).map((item) => <button type="button" key={item.id} aria-pressed={subject === item.id} className={subject === item.id ? "is-active" : ""} onClick={() => setSubject(item.id)}>{shortSubjectTitle(item.title)}</button>)}</nav> : null;
  const searchFilter = <label className="progress-search progress-search--standalone"><Icon name="search" size={17}/><input value={query} onChange={(event) => {const value=event.target.value;setQuery(value);const term=value.trim().toLocaleLowerCase();if(term)setExpanded(current=>new Set([...current,...chapters.filter(chapter=>chapter.parentChapterId&&searchableTitle(chapter).includes(term)).map(chapter=>chapter.parentChapterId!)]));}} placeholder="Search chapters" aria-label="Search chapters" /></label>;

  function applyFilters(next:Partial<{query:string;subject:string;group:string;completion:string;accountingOrder:"syllabus"|"as-number"}>){
    if(next.query!==undefined){
      setQuery(next.query);
      const term=next.query.trim().toLocaleLowerCase();
      if(term)setExpanded(current=>new Set([...current,...chapters.filter(chapter=>chapter.parentChapterId&&searchableTitle(chapter).includes(term)).map(chapter=>chapter.parentChapterId!)]));
    }
    if(next.subject!==undefined)setSubject(next.subject);
    if(next.group!==undefined)setGroup(next.group);
    if(next.completion!==undefined)setCompletion(next.completion);
    if(next.accountingOrder!==undefined)setAccountingOrder(next.accountingOrder);
    if(scrollPane.current)scrollPane.current.scrollTop=0;
  }
  function closeFilters(){
    setFiltersOpen(false);
    if(preview)filterToggleRef.current?.focus();
  }
  const hasFilters=group!=="all"||subject!=="all"||completion!=="all"||Boolean(query)||accountingOrder!=="syllabus";
  function clearFilters(){applyFilters({query:"",subject:"all",group:"all",completion:"all",accountingOrder:"syllabus"});}
  function visibleRows(items:ProgressChapter[],units=unitsByParent){return accountingOrder==="as-number"&&items[0]?.subjectTitle==="Advanced Accounting"?orderAccountingRows(items,units):items;}
  function renderRow(chapter:ProgressChapter,isUnit=false,children:ProgressChapter[]=[]){
    if(children.length){
      const open=expanded.has(chapter.id);
      return <div className={styles.disclosureHeader}>
        <button type="button" className={styles.chapterDisclosure} aria-expanded={open} aria-controls={`units-${chapter.id}`} onClick={()=>toggleExpanded(chapter.id)}>
          {!preview&&<span aria-hidden="true" className={styles.disclosureChevron}>{open?"⌄":"▸"}</span>}
          <span className={styles.chapterNumber}>{chapter.number}</span>
          <span className={styles.disclosureTitle}>{chapter.title}</span>
          {preview&&<span aria-hidden="true" className={styles.disclosureChevron}><Icon name="chevron" size="small"/></span>}
        </button>
      </div>;
    }
    return <ProgressLeaf key={chapter.id} chapter={chapter} isUnit={isUnit} saving={saving || readOnly} onToggle={mutate}/>;
  }
  const filterFields = (
    <div className={styles.filterBody}>
      {levelBrowser && <div className={styles.filterSection}>
        <span>CA level</span>
        <nav className={styles.levelChoices} aria-label="CA level">
          {PROGRESS_LEVELS.map(([level, label]) => level === levelBrowser.level || dirty || saving
            ? <span key={level} aria-current={level === levelBrowser.level ? "page" : undefined}>{label}</span>
            : <Link key={level} prefetch={false} href={level === levelBrowser.profileLevel ? "/progress" : "/progress?level=" + level}>{label}</Link>)}
        </nav>
        {dirty && <small>Save or discard your changes before switching levels.</small>}
      </div>}
            {!subjectLocked&&groups.length>1&&(preview?<div className={styles.filterSection}><FilterChoice kind="academic" label="Group" value={group} options={[["all","Both"],...groups.map(item=>[item.code,item.name] as const)]} onChange={value=>applyFilters({group:value,subject:"all"})}/></div>:<details className={styles.filterSection} open><summary><Icon name="layers" size={18}/><strong>Group</strong><Icon name="chevron" size={15}/></summary><div className={styles.filterGroupGrid} role="group" aria-label="Group"><button type="button" aria-pressed={group==="all"} onClick={()=>applyFilters({group:"all",subject:"all"})}>Both groups</button>{groups.map(item=><button key={item.code} type="button" aria-pressed={group===item.code} onClick={()=>applyFilters({group:item.code,subject:"all"})}>{item.name}</button>)}</div></details>)}
            {!subjectLocked&&(preview?<div className={styles.filterSection}><FilterChoice kind="academic" label="Subject" value={subject} options={[["all","All subjects"],...subjects.filter(item=>group==="all"||chapters.some(chapter=>chapter.subjectId===item.id&&chapter.groupCode===group)).map(item=>[item.id,shortSubjectTitle(item.title)] as const)]} onChange={value=>applyFilters({subject:value})}/></div>:<details className={styles.filterSection} open><summary><Icon name="book" size={18}/><strong>Subject</strong><Icon name="chevron" size={15}/></summary><div className={styles.filterSubjectGrid} role="group" aria-label="Subject"><button type="button" aria-pressed={subject==="all"} onClick={()=>applyFilters({subject:"all"})}>All subjects</button>{subjects.filter(item=>group==="all"||chapters.some(chapter=>chapter.subjectId===item.id&&chapter.groupCode===group)).map(item=><button key={item.id} type="button" aria-pressed={subject===item.id} onClick={()=>applyFilters({subject:item.id})} title={item.title}>{shortSubjectTitle(item.title)}</button>)}</div></details>)}
            {preview?<FilterReveal open={accountingAvailable}><div className={styles.filterSection}><FilterChoice label="Accounts order" value={accountingOrder} options={[["syllabus","Syllabus order","Syllabus"],["as-number","AS number"]]} onChange={value=>applyFilters({accountingOrder:value==="as-number"?"as-number":"syllabus"})}/></div></FilterReveal>:accountingAvailable&&<details className={styles.filterSection} open><summary><Icon name="sort" size={18}/><strong>Order</strong><Icon name="chevron" size={15}/></summary><FilterDropdown<"syllabus"|"as-number"> label="Accounts order" value={accountingOrder} options={[{value:"syllabus",label:"Syllabus order"},{value:"as-number",label:"AS number"}]} onChange={value=>applyFilters({accountingOrder:value})}/></details>}
            {preview?<div className={styles.filterSection}><FilterChoice label="Completion" value={completion} options={[["all","All chapters","All"],["pending","Still to complete","Pending"],["done","Completed","Done"]]} onChange={value=>applyFilters({completion:value})}/></div>:<details className={styles.filterSection} open><summary><Icon name="checklist" size={18}/><strong>Completion</strong><Icon name="chevron" size={15}/></summary><FilterDropdown label="Completion" value={completion} options={[{value:"all",label:"All chapters"},{value:"pending",label:"Still to complete"},{value:"done",label:"Completed"}]} onChange={value=>applyFilters({completion:value})}/></details>}
            {preview&&<FilterReveal open={hasFilters}><Button type="button" variant="secondary" size="sm" className={styles.clearFilters} onClick={clearFilters}>Clear filters</Button></FilterReveal>}
          </div>
  );
  const toolbar = (
      <div className="progress-action-bar">
        {redesign ? <div className={styles.trackerTitle}>
          {preview ? <h2>Syllabus tracker</h2> : <h2 ref={titleTrack} className={styles.subjectTitleTrack} aria-label="Chapter tracker"><span data-title-layer className={styles.defaultTitle}>Chapter tracker</span>{grouped.map(item=><span key={item.title} data-title-layer className={styles.subjectTitleLayer} aria-hidden="true">{shortSubjectTitle(item.title)}</span>)}</h2>}
          {preview&&<span className={styles.resultCount}>{overview.total} {overview.total===1?"unit":"units"}</span>}
        </div> : searchFilter}
        {redesign&&(preview?<Input className={styles.candidateSearch} leading={<Icon name="search" size="small"/>} value={query} onChange={event=>applyFilters({query:event.target.value})} placeholder="Search chapters…" aria-label="Search chapters"/>:<label className={styles.toolbarSearch}><Icon name="search" size={18}/><input value={query} onChange={event=>applyFilters({query:event.target.value})} placeholder="Search chapters…" aria-label="Search chapters"/></label>)}
        {preview&&!previewDesktop&&<CollectionFilterSheet open={filtersOpen} onOpenChange={setFiltersOpen} label="Chapter filters" active={hasFilters}>{filterFields}</CollectionFilterSheet>}
        {!demo&&<div className="progress-export-actions">
          <button type="button" onClick={downloadExcel} aria-label="Download Excel" title={redesign ? "Download Excel" : undefined}>
            {redesign ? <Icon name="download" size={18} /> : "Download Excel"}
          </button>
        </div>}
        <div className="progress-draft-actions">
          {readOnly ? <span className={styles.levelMode}>Read-only syllabus</span> : preview?<div className={styles.commitActions} data-dirty={dirty}>
            <span role="status" className="ca:sr-only">{saveState==="saving"?"Saving changes":dirty?"Unsaved changes":"All changes saved"}</span>
            {dirty&&<Button type="button" variant="secondary" size="sm" disabled={saveState==="saving"} onClick={discardChanges}>Discard</Button>}
            <Button type="button" className={styles.commitButton} variant={dirty?"primary":"secondary"} size="sm" aria-disabled={!dirty||undefined} title={dirty?"Unsaved changes. Summary reflects saved progress.":"All changes saved."} isLoading={saveState==="saving"} loadingLabel="Saving…" onClick={()=>{if(dirty&&saveState!=="saving")void saveChanges();}}>
              <span className={styles.commitIcon}><Icon name={dirty?"alert":"check"} size="small"/></span>
              {dirty?"Save changes":"Saved"}
            </Button>
          </div>:<><button type="button" className="ui-button ui-button--secondary" disabled={!dirty || saveState === "saving"} onClick={discardChanges}>Discard</button>
          <button type="button" className="ui-button ui-button--primary" disabled={!dirty || saveState === "saving"} onClick={() => void saveChanges()}>{saveState === "saving" ? "Saving…" : "Save changes"}</button></>}
        </div>
      </div>
  );
  return (
    <div className={redesign ? `progress-workspace ${styles.workspace}` : "progress-workspace"} data-filters-open={redesign?filtersOpen:undefined} data-compact-filters={preview&&!previewDesktop||undefined}>
      {redesign ? <>
      {!preview&&filtersOpen&&<button type="button" className={styles.filterBackdrop} onClick={closeFilters} aria-label="Close filters"/>}
      {(!preview||previewDesktop)&&<aside className={styles.sidebar} aria-label="Chapter filters" onKeyDown={preview ? event=>{if(event.key==="Escape"&&!event.defaultPrevented&&filtersOpen){event.preventDefault();closeFilters();}} : undefined}>
        <div className={styles.filterHeader}>{preview?<>{filtersOpen&&<h2>Filters</h2>}<FilterRailToggle ref={filterToggleRef} open={filtersOpen} controls="progress-filters" mobileLabel label={filtersOpen?"Collapse filters":"Expand filters"} onToggle={()=>setFiltersOpen(!filtersOpen)}/></>:<><h2 aria-hidden={!filtersOpen}><Icon name="filter" size={21}/>Filters</h2><button ref={filterToggleRef} type="button" className={styles.filterToggle} onClick={()=>setFiltersOpen(!filtersOpen)} aria-controls="progress-filters" aria-expanded={filtersOpen} aria-label={filtersOpen?"Collapse filters":"Expand filters"} title={filtersOpen?"Collapse filters":"Expand filters"}><Icon name="panel-left" size={19}/></button></>}</div>
        <div className={styles.filterForm} id="progress-filters" inert={!filtersOpen} aria-hidden={!filtersOpen}>
          {filterFields}
        </div>
      </aside>}</> : <>{groupFilter}{subjectFilter}</>}
      <div className={redesign ? styles.content : undefined} style={redesign ? undefined : { display: "contents" }}>
      {preview ? <Card className={styles.candidateTracker} role="region" aria-label="Syllabus tracker">
        {toolbar}
        <div className={styles.candidateOverview} role="group" aria-label={`Syllabus progress: ${overviewScope}`}>
          <div className={styles.candidateMetrics}>
            {metrics.map(metric=><div key={metric.key} className={styles.candidateMetric} data-completion={metric.key==="completed"||undefined}>
              <span>{previewDesktop?metric.label:metric.short}</span>
              <strong>{metric.count}{metric.key==="completed"&&<small> · {firstPercent}%</small>}</strong>
              <ProgressTrack value={metric.count} max={Math.max(1,overview.total)} label={`${metric.key==="completed"?"Units completed":metric.label}: ${overviewScope}`}/>
            </div>)}
          </div>
        </div>
      </Card> : toolbar}

      <div ref={scrollPane} className={redesign?styles.scrollBody:undefined} style={redesign?undefined:{display:"contents"}} tabIndex={redesign?0:undefined} role={redesign?"region":undefined} aria-label={redesign?"Chapter progress list":undefined}>
      {redesign && !preview && <section className={styles.overview} aria-label={`Syllabus progress: ${overviewScope}`}>
        <div className={styles.overviewMain}>
          <span className={styles.overviewBook}><Icon name="book" size={25}/></span>
          <div className={styles.overviewDetails}>
            <h2>Completion <small>· {overviewScope} ({overviewChapterCount} {overviewChapterCount===1?"chapter":"chapters"})</small></h2>
            <div className={styles.overviewMeasure}>
              <strong>{overview.completed}<small> / {overview.total} {overview.total===1?"unit":"units"}</small></strong>
              <ProgressTrack value={overview.completed} max={Math.max(1,overview.total)} label={`Units completed: ${overviewScope}`} />
            </div>
          </div>
        </div>
        <dl>
          <div><Icon name="refresh" size={26}/><dt>Revision 1</dt><dd>{overview.revision1} <small>{overview.revision1===1?"unit":"units"}</small></dd></div>
          <div><Icon name="notes" size={26}/><dt>Test 1</dt><dd>{overview.test1} <small>{overview.test1===1?"unit":"units"}</small></dd></div>
        </dl>
      </section>}
      {message ? preview ? (saveState==="error"?<StatusState state="error" title="Progress not saved" description={message} action={<Button type="button" variant="secondary" size="sm" onClick={()=>void saveChanges()}>Retry</Button>}/>:null) : <div className={`progress-save-error${saveState==="saved"?" progress-save-state--saved":""}`} role="status"><span><Icon name="bell" size={15}/>{message}</span></div> : null}

      {hasResults ? <div className="progress-subject-sections">{grouped.map((subjectSection) => <section className="progress-subject-section" key={subjectSection.title} data-progress-subject><h2 data-progress-subject-heading title={subjectSection.title}>{shortSubjectTitle(subjectSection.title)}</h2>{subjectSection.sections.map((section) => <div className="progress-syllabus-section" key={section.title ?? "chapters"}>{section.title ? <h3>{section.title}</h3> : null}<div className="progress-chapter-list">{visibleRows(section.chapters,visibleUnitsByParent).map(chapter=>{const children=visibleUnitsByParent.get(chapter.id)??[];const open=expanded.has(chapter.id);return <div key={chapter.id} className={styles.chapterGroup} style={{"--progress-expanded-units":open?children.length:0} as CSSProperties} data-expandable={children.length>0} data-expanded={children.length>0&&open}>{renderRow(chapter,Boolean(chapter.parentChapterId),children)}{children.length>0&&(preview?<div className={styles.unitReveal} data-open={open} inert={!open} aria-hidden={!open}><div className={styles.unitList} id={`units-${chapter.id}`} role="group" aria-label={`${chapter.title} sub-units`}>{children.map(unit=>renderRow(unit,true))}</div></div>:<div className={styles.unitList} id={`units-${chapter.id}`} hidden={!open}>{children.map(unit=>renderRow(unit,true))}</div>)}</div>;})}</div></div>)}</section>)}</div> : preview ? <EmptyState icon="search" title="No matching chapters" description="Try a different search or clear the filters." announce action={<Button type="button" variant="secondary" size="sm" onClick={clearFilters}>Clear filters</Button>}/> : <div className="progress-empty"><Icon name="search"/><h3>No chapters match these filters</h3><p>{redesign ? "Try a different search or filter." : "Clear the search or broaden the subject/group selection."}</p></div>}

      {redesign&&!subjectLocked&&<Link className={styles.performanceLink} href="/practice/performance">View Practice Performance <Icon name="arrow" size={12}/></Link>}
      </div>
      </div>
      <dialog ref={resetDialog} className={styles.resetDialog} onCancel={()=>setReset(null)} aria-labelledby="progress-reset-title">
        {reset&&resetRow&&<><h2 id="progress-reset-title">Clear progress?</h2><p>Unticking {STAGES.find(stage=>stage.key===reset.stage)?.label} for <strong>{resetRow.title}</strong> will also clear:</p><ul>{resetStages.map(stage=><li key={stage}>{STAGES.find(item=>item.key===stage)?.label}</li>)}</ul><p>Recorded test marks and attempts will not be deleted. Other chapter and sub-unit milestones are unchanged.</p><div className={styles.dialogActions}><button type="button" className="ui-button ui-button--secondary" autoFocus onClick={()=>setReset(null)}>Cancel</button><button type="button" className="ui-button ui-button--primary" onClick={()=>{applyToggle(reset.chapterId,reset.stage,false);setReset(null);}}>Clear progress</button></div></>}
      </dialog>
    </div>
  );
}







"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Tabs } from "@/components/ui/tabs";
import { ResourcesPreview } from "@/app/(student)/resources-preview/resources-preview";
import { ProgressTracker } from "@/components/progress/progress-tracker";
import tracker from "@/components/progress/progress-preview.module.css";
import { PlannerClient } from "@/components/planner/planner-client";
import { PracticeOverview } from "@/components/practice/overview";
import { TestCentre } from "@/components/practice/test-centre";
import { NotesV2Workspace } from "@/components/notes/notes-v2-workspace";
import { FileManager } from "@/components/resources/file-manager";
import { StudyTimer } from "@/components/study/study-timer";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { StudentContextProvider } from "@/components/academic/student-context-provider";
import type { StudentContextContract } from "@/lib/academic/student-context";
import type { ProgressChapter, ProgressReadyModel, ProgressState } from "@/lib/progress/types";
import { buildAnalytics } from "@/lib/progress/analytics-model";
import { trackableRows } from "@/lib/progress/tracked-rows.mjs";
import type { PlannerReadyModel, PlannerTask } from "@/lib/planner/types";
import type { StudyReadyModel, StudySessionItem } from "@/lib/study/types";
import type { ManagedFile } from "@/lib/resources/file-manager";
import type { Material } from "@/lib/resources/material-rows";
import styles from "./public-showcase.module.css";

export type ShowcaseCatalog = { level: string; name: string; groups: { id: string; name: string; code?:string }[]; subjects: { id: string; title: string; groupId: string; slug?:string; chapters: { id: string; number: string; title: string; sectionKey?:string|null; units: { id: string; number: string; title: string }[] }[] }[] };
export type ShowcaseResource = Material;
const tabs = [
  {id:"planner",label:"Planner",href:"/planner"},
  {id:"progress",label:"Progress",href:"/progress"},
  {id:"practice",label:"Practice",href:"/practice"},
  {id:"tests",label:"Tests",href:"/practice/tests"},
] as const;
const stages = [
  {id:"demo",label:"Study workspace"},
  {id:"resources",label:"Resources"},
  {id:"notes",label:"Notes"},
  {id:"files",label:"My Files"},
  {id:"focus",label:"Pomodoro"},
  {id:"analytics",label:"Analytics"},
] as const;
const emptyState:ProgressState={completed_at:null,revision_1_at:null,revision_2_at:null,test_1_at:null,test_2_at:null};
const sampleDate="2026-01-01T00:00:00.000Z";
function makeProgress(catalog:ShowcaseCatalog|undefined, states:Record<string,ProgressState>):ProgressReadyModel {
  const chapters:ProgressChapter[]=[],units:ProgressChapter[]=[];
  for(const subject of catalog?.subjects??[]){
    const group=catalog?.groups.find(g=>g.id===subject.groupId);
    for(const c of subject.chapters){
      const row:ProgressChapter={id:c.id,number:c.number,title:c.title,subjectId:subject.id,subjectTitle:subject.title,subjectSlug:subject.slug??subject.id,groupCode:group?.code??group?.id??"all",groupName:group?.name??"All papers",sectionKey:c.sectionKey??null,state:states[c.id]??emptyState,updatedAt:null};
      chapters.push(row);
      for(const u of c.units)units.push({...row,id:u.id,parentChapterId:c.id,number:u.number,title:u.title,state:states[u.id]??emptyState});
    }
  }
  const tracked=trackableRows(chapters,units);
  return {mode:"ready",viewerName:"Demo student",levelName:catalog?.name??"CA Intermediate",attemptKey:"demo",groupLabel:"All groups",chapters,units,analytics:buildAnalytics(tracked,[]),history:[]};
}
function makeSubjects(catalog:ShowcaseCatalog|undefined){
  return (catalog?.subjects??[]).map(s=>({id:s.id,slug:s.slug??s.id,title:s.title,chapters:s.chapters.map(c=>({id:c.id,number:c.number,title:c.title,topics:c.units.map(u=>({id:u.id,title:u.title,kind:"unit",unitNumber:u.number}))}))}));
}
function makeContext(catalog:ShowcaseCatalog|undefined):StudentContextContract{
  const level=catalog?.level==="foundation"?"foundation":catalog?.level==="final"?"final":"intermediate";
  return {contractVersion:1,mode:"guest",userId:null,displayName:"Demo student",role:"guest",entitlements:[],timezone:"Asia/Kolkata",dailyTargetMinutes:120,locale:"en-IN",selection:{level,group:level==="foundation"?"not_applicable":"both",attemptKey:"demo"},levelId:null,groupIds:[],subjectIds:catalog?.subjects.map(s=>s.id)??[],syllabusVersionIds:[],contextKey:"public-home-tour",issue:null};
}
function makePlanner(catalog:ShowcaseCatalog|undefined,day:string):PlannerReadyModel{
  const subjects=makeSubjects(catalog);
  const tasks:PlannerTask[]=subjects.slice(0,3).map((s,i)=>({id:"demo-task-"+i,title:(i===0?"Study ":i===1?"Revise ":"Practise ")+(s.chapters[0]?.title??s.title),notes:null,taskKind:i===1?"revision":"study",subjectId:s.id,chapterId:s.chapters[0]?.id??null,subjectTitle:s.title,chapterTitle:s.chapters[0]?.title??null,dueAt:day+"T12:00:00.000Z",scheduleMode:"flexible",targetDate:day,estimatedMinutes:45,status:"todo",completedAt:null}));
  return {mode:"ready",viewerName:"Demo student",timezone:"Asia/Kolkata",subjects,tasks,goals:[],countdown:{attemptKey:null,attemptLabel:null,anchorDate:null,endDate:null,daysRemaining:null,milestone:"unavailable",periodStatus:"unavailable",source:"unavailable"},notifications:[],notificationPreferences:{revisionDue:false,testTomorrow:false,goalNearCompletion:false,doubtAnswered:false,buddyActivity:false,frequency:"off",maxPerDay:1}};
}
function makeStudy(catalog:ShowcaseCatalog|undefined,sessions:StudySessionItem[]):StudyReadyModel {
  const seconds=sessions.reduce((sum,s)=>sum+s.durationSeconds,0);
  return {mode:"ready",viewerName:"Demo student",levelName:catalog?.name??"CA Intermediate",groupLabel:"All groups",attemptKey:"demo",subjects:makeSubjects(catalog),tasks:[],timer:null,pendingReflection:null,analytics:{todaySeconds:seconds,last7DaysSeconds:seconds,sessionCountLast7Days:sessions.length,streakDays:sessions.length?1:0,daily:[],recentSessions:sessions}};
}
function OpenPage({href,label}:{href:string;label:string}){
  return <Button asChild variant="secondary"><Link href={href}>Open {label} <Icon name="arrow" /></Link></Button>;
}
function WindowBar({href,label}:{href:string;label:string}){
  return <div className={styles.windowBar}><span className={styles.brand}><BrandLogo decorative placement="publicNavigation"/> CA Progress</span><OpenPage href={href} label={label}/></div>;
}
function Scene({id,label,title,description,href,children}:{id:string;label:string;title:string;description:string;href:string;children:ReactNode}){
  return <section id={id} data-tour-stage className={styles.scene} aria-labelledby={id+"-title"}>
    <div className={styles.sceneHeading}><span className={styles.sectionLabel}>{label}</span><h2 id={id+"-title"}>{title}</h2><p>{description}</p></div>
    <div className={styles.productWindow}><WindowBar href={href} label={label}/><div className={styles.featureWindow}>{children}</div></div>
  </section>;
}
function FilesSurface({catalog,auto}:{catalog:ShowcaseCatalog|undefined;auto:boolean}){
  const subjects=useMemo(()=>makeSubjects(catalog).slice(0,3),[catalog]);
  const [context,setContext]=useState({subjectId:"",chapterId:""});
  const touched=useRef(false);
  useEffect(()=>{if(auto&&!touched.current&&subjects[0])setContext({subjectId:subjects[0].id,chapterId:""});},[auto,subjects]);
  const files:ManagedFile[]=subjects.flatMap((subject,i)=>[
    {name:"Revision notes",kind:"note" as const,extension:"NOTE",size:null,excerpt:"Example study notes"},
    {name:"Practice worksheet",kind:"document" as const,extension:"XLSX",size:24000,excerpt:"Example accounting worksheet"},
    {name:"Study material",kind:"pdf" as const,extension:"PDF",size:240000,excerpt:"Example study document"},
  ].map((f,j)=>({...f,key:"demo-file-"+i+"-"+j,id:"demo-file-"+i+"-"+j,filename:f.name,modified:sampleDate,subjectIds:[subject.id],subject:subject.title,chapterId:null,chapter:null,owner:"Demo student",status:"Sample",important:j===0,href:"/my-study-files",canManage:false})));
  return <div onPointerDownCapture={()=>{touched.current=true;}} onKeyDownCapture={()=>{touched.current=true;}}><FileManager preview files={files} title="My Files" initialLayout="grid" subjects={subjects} academicContext={context} onContextChange={setContext}/></div>;
}
function useScrollStory(root: RefObject<HTMLDivElement | null>, enabled: boolean, onStage: (id: string) => void) {
  const callback = useRef(onStage);
  useEffect(() => { callback.current = onStage; }, [onStage]);

  useEffect(() => {
    const node = root.current;
    if (!node || !enabled) return;

    const sections = [...node.querySelectorAll<HTMLElement>("[data-tour-stage]")];
    const links = [...node.querySelectorAll<HTMLAnchorElement>("[data-tour-link]")];
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const visited = new Set<string>();
    let frame = 0;
    let current = "";

    const paint = () => {
      frame = 0;
      const height = window.innerHeight;
      const reduced = motion.matches || document.documentElement.dataset.reduceMotion === "true";
      const bounds = sections.map(section => ({ section, rect: section.getBoundingClientRect() }));
      const readingLine = height * 0.55;
      const active = bounds.find(({ rect }) => rect.top <= readingLine && rect.bottom > readingLine)?.section.id ?? "";

      for (const { section, rect } of bounds) {
        const arrival = Math.max(0, Math.min(1, (height * 0.96 - rect.top) / (height * 0.52)));
        section.style.setProperty("--tour-enter", String(reduced ? 1 : arrival));
        section.dataset.current = String(section.id === active);
      }

      if (current !== active) {
        current = active;
        for (const link of links) {
          if (link.dataset.tourLink === active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        }
      }

      if (!reduced && active && !visited.has(active)) {
        visited.add(active);
        callback.current(active);
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const resize = new ResizeObserver(schedule);
    sections.forEach(section => resize.observe(section));
    const preferences = new MutationObserver(schedule);
    preferences.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reduce-motion"] });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    motion.addEventListener("change", schedule);
    schedule();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      preferences.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, [root, enabled]);
}
export function PublicShowcase({catalogs,resources,autoTour=true,date=new Date().toISOString().slice(0,10)}:{catalogs:ShowcaseCatalog[];resources:ShowcaseResource[];autoTour?:boolean;date?:string}){
  const root=useRef<HTMLDivElement>(null);
  const touched=useRef(new Set<string>());
  const [level,setLevel]=useState(catalogs.find(c=>c.level==="intermediate")?.level??catalogs[0]?.level??"intermediate");
  const catalog=catalogs.find(c=>c.level===level);
  const [states,setStates]=useState<Record<string,ProgressState>>({});
  const [autoRevision,setAutoRevision]=useState(0);
  const [active,setActive]=useState("progress");
  const [testView,setTestView]=useState("");
  const [testLevel,setTestLevel]=useState("intermediate");
  const [fileAuto,setFileAuto]=useState(false);
  const [focusAuto,setFocusAuto]=useState(false);
  const [sessions,setSessions]=useState<StudySessionItem[]>([]);
  const progress=useMemo(()=>makeProgress(catalog,states),[catalog,states]);
  const student=useMemo(()=>makeContext(catalog),[catalog]);
  const planner=useMemo(()=>makePlanner(catalog,date),[catalog,date]);
  const study=useMemo(()=>makeStudy(catalog,sessions),[catalog,sessions]);
  const onSave=useCallback((rows:ProgressChapter[])=>setStates(old=>({...old,...Object.fromEntries(rows.map(r=>[r.id,r.state]))})),[]);
  const complete=useCallback((seconds:number)=>{
    const now=new Date().toISOString();
    setSessions(old=>[{id:"demo-session-"+old.length,subjectId:null,chapterId:null,subjectTitle:null,chapterTitle:null,taskId:null,planItemId:null,intendedTaskTitle:"Demo focus session",pauseCount:0,pausedSeconds:0,completionState:"completed",understandingScore:null,focusRating:null,reflectionSavedAt:null,startedAt:new Date(Date.now()-seconds*1000).toISOString(),endedAt:now,durationSeconds:seconds,mode:"pomodoro",timezone:"Asia/Kolkata"},...old]);
  },[]);
  useScrollStory(root,autoTour,id=>{
    if(touched.current.has(id))return;
    if(id==="demo"){
      const first=trackableRows(progress.chapters,progress.units??[]).slice(0,2);
      if(first.length){setStates(old=>({...old,...Object.fromEntries(first.map(r=>[r.id,{...emptyState,completed_at:sampleDate}]))}));setAutoRevision(n=>n+1);}
    }
    if(id==="files")setFileAuto(true);
    if(id==="focus")setFocusAuto(true);
  });
  const chosen=tabs.find(t=>t.id===active)??tabs[1];
  return <StudentContextProvider value={student} demo><div ref={root} className={styles.site} onPointerDownCapture={e=>{const id=(e.target as HTMLElement).closest("[data-tour-stage]")?.id;if(id)touched.current.add(id);}} onKeyDownCapture={e=>{const id=(e.target as HTMLElement).closest("[data-tour-stage]")?.id;if(id)touched.current.add(id);}}>
    <header className={styles.header}><div className={styles.headerInner}><Link href="/home-preview" className={styles.brand}><BrandLogo decorative placement="publicNavigation"/><span>CA Progress</span></Link><nav aria-label="Public navigation" className={styles.nav}><Link href="/pricing">Pricing</Link><Button asChild variant="secondary"><Link href="/login?next=%2Fdashboard">Sign in</Link></Button></nav></div><nav aria-label="Explore features" className={styles.tourRail}>{stages.map(s=><a key={s.id} href={"#"+s.id} data-tour-link={s.id}>{s.label}</a>)}</nav></header>
    <main className={styles.main}>
      <section className={styles.hero} aria-labelledby="hero-title"><div className={styles.heroCopy}><h1 id="hero-title">Your entire CA journey.<br/><span>One connected workspace.</span></h1><p>Plan your studies, track your syllabus, practise, make notes and prepare for exams — all in one place.</p><div className={styles.controls}><Button asChild><Link href="/dashboard">Open workspace <Icon name="arrow"/></Link></Button><Button asChild variant="secondary"><a href="#demo">Explore the workspace</a></Button></div></div></section>
      <section id="demo" data-tour-stage className={styles.scene} aria-labelledby="demo-title"><div className={styles.sceneHeading}><span className={styles.sectionLabel}>Study workspace</span><h2 id="demo-title">From planning to exam day.</h2><p>Explore your syllabus and study plan with the same controls you use after signing in.</p></div><div className={styles.productWindow}><WindowBar href={chosen.href} label={chosen.label}/><Tabs ariaLabel="Explore CA Progress features" value={active} onValueChange={setActive} items={tabs.map(t=>({value:t.id,label:t.label,content:<div className={styles.demoPanel} role="region" aria-label={t.label+" demo content"} tabIndex={0}>{t.id==="progress"?<div className={styles.trackerDemo}><label className={styles.levelControl}>Level <select value={level} onChange={e=>setLevel(e.target.value)}>{catalogs.map(c=><option key={c.level} value={c.level}>{c.name}</option>)}</select></label><div className={tracker.page} data-progress-preview><ProgressTracker key={level+"-"+autoRevision} model={progress} redesign preview demo={{onSave}}/></div></div>:t.id==="planner"?<PlannerClient model={planner} redesign demo/>:t.id==="practice"?<PracticeOverview model={{context:student,subjects:makeSubjects(catalog),attemptLabel:null,data:null,progress:null}}/>:<TestCentre data={{stats:{taken:0,average:null,best:null},recent:[],resume:null,upcoming:null,catalogue:[]}} view={testView} level={testLevel} timezone="Asia/Kolkata" demoNavigate={(view,nextLevel)=>{setTestView(view);setTestLevel(nextLevel);}}/>}</div>}))}/></div></section>
      <Scene id="resources" label="Resources" href="/resources" title="Find the right study material." description="Filter exam papers and answers by course, subject and attempt. Select a paper or answer to open Resources."><div className={styles.resourceWindow}><ResourcesPreview materials={resources} initialLevel="intermediate" initialParams={{category:"pyq"}} demo/></div></Scene>
      <Scene id="notes" label="Notes" href="/notes" title="Make your revision your own." description="Try the actual Notes editor, create a notebook and use its handwriting and accounting-format tools. Demo notebooks are separate from your own."><div className={styles.notesWindow}><NotesV2Workspace source="/notes-2/app/?publicDemo=1" demo/></div></Scene>
      <Scene id="files" label="My Files" href="/my-study-files" title="Everything in its place." description="Browse example subject folders using the production file manager. Filter, select, inspect and switch file layouts."><FilesSurface catalog={catalog} auto={fileAuto}/></Scene>
      <Scene id="focus" label="Pomodoro" href="/study" title="Make time for focused study." description="The real focus timer starts a short sample session as you arrive. Pause, resume or run your own session."><StudyTimer model={study} demo={{auto:focusAuto,onComplete:complete}}/></Scene>
      <Scene id="analytics" label="Analytics" href="/analytics" title="Watch your study effort add up." description="The real analytics interface reflects progress you save and focus sessions completed during this tour."><AnalyticsWorkspace model={progress} study={study} planning={null} phase9={{mode:"guest"}} demo/></Scene>
      <section className={styles.finalSection}><h2>Ready to build your study routine?</h2><div className={styles.controls}><Button asChild><Link href="/dashboard">Open workspace</Link></Button><Button asChild variant="secondary"><Link href="/pricing">View plans and pricing</Link></Button></div></section>
    </main><footer className={styles.footer}><span>CA Progress</span><Link href="/">Current homepage</Link><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link></footer>
  </div></StudentContextProvider>;
}

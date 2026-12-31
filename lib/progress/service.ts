import "server-only";

import type { CALevel } from "@/lib/profile/validation";
import { getAcademicCatalog } from "@/lib/academic/query";
import { getStudentContext, selectionForAcademicQuery } from "@/lib/academic/student-context";
import { getHotProgressRows, getHotDashboardProgress, getHotProgressUnits } from "@/lib/data/d1/hot-screens";
import { rollupStageState } from "./rollup.mjs";
import { buildAnalytics, overallPercent, percent } from "./analytics-model";
import { trackableRows } from "./tracked-rows.mjs";
import type { Database } from "@/lib/data/database.types";
import type {
  ProgressChapter,
  ProgressHistoryItem,
  ProgressPageModel,
  ProgressReadyModel,
  ProgressState,
} from "./types";

type ProgressRow = Database["public"]["Tables"]["chapter_progress"]["Row"];
type EventRow = Database["public"]["Tables"]["progress_events"]["Row"];

const EMPTY_STATE: ProgressState = {
  completed_at: null,
  revision_1_at: null,
  revision_2_at: null,
  test_1_at: null,
  test_2_at: null,
};

function stateFromRow(row?: ProgressRow | null): ProgressState {
  if (!row) return { ...EMPTY_STATE };
  return {
    completed_at: row.completed_at,
    revision_1_at: row.revision_1_at,
    revision_2_at: row.revision_2_at,
    test_1_at: row.test_1_at,
    test_2_at: row.test_2_at,
  };
}

function groupLabel(groupChoice: string, groups: Array<{ code: string; name: string }>) {
  if (groupChoice === "both") return "Both groups";
  if (groupChoice === "not_applicable") return groups[0]?.name ?? "All papers";
  return groups.find((group) => group.code === groupChoice)?.name ?? groupChoice.replaceAll("_", " ");
}

export async function getProgressPageModel(subjectSlug?: string | null, browseLevel?: CALevel | null): Promise<ProgressPageModel> {
  const context = await getStudentContext();
  if (context.mode === "guest") return { mode: "guest" };
  const name = context.displayName;
  if (context.mode !== "ready" || !context.selection || !context.userId) return { mode: "setup", viewerName: name };
  const level = browseLevel ?? context.selection.level;
  const readOnly = level !== context.selection.level;
  const catalog = await getAcademicCatalog(readOnly
    ? { level, group: "all" }
    : selectionForAcademicQuery(context));
  const levelBrowser = browseLevel === undefined ? undefined : {
    level, profileLevel: context.selection.level, readOnly,
  };
  const matchingLevel = catalog.selectedLevel.code === level ? catalog.subjects : [];
  const subjects = subjectSlug ? matchingLevel.filter((subject) => subject.slug === subjectSlug) : matchingLevel;
  const chapterIds = subjects.flatMap((subject) => subject.chapters.map((chapter) => chapter.id));
  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [hot,units] = await Promise.all([getHotProgressRows(context.userId, chapterIds, sevenDaysAgo),getHotProgressUnits(context.userId,chapterIds)]);
  const rowByChapter = new Map(hot.progress.map((row) => [row.chapter_id, row]));
  const groupsById = new Map(catalog.groups.map((group) => [group.id, group]));
  const baseChapters: ProgressChapter[] = subjects.flatMap((subject) => {
    const group = groupsById.get(subject.groupId);
    return subject.chapters.map((chapter) => ({ id: chapter.id, number: chapter.number, title: chapter.title, subjectId: subject.id, subjectTitle: subject.title, subjectSlug: subject.slug, groupCode: group?.code ?? "all", groupName: group?.name ?? "All papers", sectionKey: chapter.sectionKey, state: stateFromRow(rowByChapter.get(chapter.id) as ProgressRow | undefined), updatedAt: rowByChapter.get(chapter.id)?.updated_at ?? null }));
  });
  const unitsByChapter=new Map<string,typeof units>();
  for(const unit of units){const list=unitsByChapter.get(unit.chapter_id)??[];list.push(unit);unitsByChapter.set(unit.chapter_id,list);}
  const chapters=baseChapters;
  const subUnits:ProgressChapter[]=chapters.flatMap(chapter=>(unitsByChapter.get(chapter.id)??[]).map((unit,index)=>({...chapter,id:unit.id,parentChapterId:chapter.id,number:unit.topic_kind==="accounting_standard"?(unit.unit_number??chapter.number):`${chapter.number}.${unit.unit_number??index+1}`,title:unit.title,state:stateFromRow(unit as unknown as ProgressRow),updatedAt:unit.updated_at})));
  const titleByChapter = new Map([...chapters,...subUnits].map((chapter) => [chapter.id, chapter.title]));
  const summaryChapters=trackableRows(chapters,subUnits);
  return { mode: "ready", levelBrowser, viewerName: name, levelName: catalog.selectedLevel.name, attemptKey: readOnly ? catalog.selectedAttempt ?? "" : context.selection.attemptKey, groupLabel: readOnly ? "All papers" : groupLabel(context.selection.group, catalog.groups), chapters, units:subUnits, analytics: buildAnalytics(summaryChapters, hot.weeklyEvents as EventRow[]), history: (hot.events as EventRow[]).slice(0, 20).map((event) => ({ id: event.id, chapterId: event.chapter_id, chapterTitle: titleByChapter.get(event.chapter_id) ?? "Chapter", stage: event.stage as ProgressHistoryItem["stage"], action: event.action as ProgressHistoryItem["action"], createdAt: event.created_at, canUndo: event.action !== "undo" && !event.undone_at })) } satisfies ProgressReadyModel;
}

export async function getProgressAnalyticsForDashboard(userId: string, chapterIds: string[]) {
  if (!chapterIds.length) return { overallPercent: 0, byChapter: new Map<string, ProgressState>() };
  const [rows,units]=await Promise.all([getHotDashboardProgress(userId,chapterIds),getHotProgressUnits(userId,chapterIds)]);
  const byChapter = new Map(rows.map((row) => [row.chapter_id, stateFromRow(row as ProgressRow)]));
  const unitStates=groupUnitStates(units);
  const trackedStates=statesForTrackedChapters(chapterIds,byChapter,unitStates);
  applyUnitRollups(byChapter,unitStates);
  return { overallPercent: overallPercent(trackedStates), byChapter };
}


type DashboardSummarySubject = {
  id: string;
  title: string;
  slug: string;
  groupCode: string;
  groupName: string;
  chapterCount: number;
  chapterIds: string[];
};

export async function getProgressDashboardSummary(userId: string, subjects: DashboardSummarySubject[]) {
  const chapterIds = [...new Set(subjects.flatMap((subject) => subject.chapterIds))];
  const [rows,units]=await Promise.all([chapterIds.length?getHotDashboardProgress(userId,chapterIds):Promise.resolve([]),getHotProgressUnits(userId,chapterIds)]);
  const statesByChapter = new Map(rows.map((row) => [row.chapter_id, stateFromRow(row as ProgressRow)]));
  const unitStates=groupUnitStates(units);
  const states = statesForTrackedChapters(chapterIds,statesByChapter,unitStates);
  const count = (key: keyof ProgressState) => states.filter((state) => state[key]).length;

  const subjectSummaries = subjects.map((subject) => {
    const subjectStates = statesForTrackedChapters(subject.chapterIds,statesByChapter,unitStates);
    return {
      id: subject.id,
      title: subject.title,
      slug: subject.slug,
      groupCode: subject.groupCode,
      groupName: subject.groupName,
      chapterCount: subjectStates.length,
      completedCount: subjectStates.filter((state) => state.completed_at).length,
      completionPercent: percent(countStates(subjectStates, "completed_at"), subjectStates.length),
      revisionPercent: percent(countStates(subjectStates, "revision_1_at") + countStates(subjectStates, "revision_2_at"), subjectStates.length * 2),
      testPercent: percent(countStates(subjectStates, "test_1_at") + countStates(subjectStates, "test_2_at"), subjectStates.length * 2),
      overallPercent: overallPercent(subjectStates),
    };
  });

  const groupSummaries = [...new Map(subjects.map((subject) => [subject.groupCode, { code: subject.groupCode, name: subject.groupName }])).values()].map((group) => {
    const groupIds = subjects.filter((subject) => subject.groupCode === group.code).flatMap((subject) => subject.chapterIds);
    const groupStates = statesForTrackedChapters(groupIds,statesByChapter,unitStates);
    return { code: group.code, name: group.name, chapterCount: groupStates.length, completedCount: countStates(groupStates, "completed_at"), overallPercent: overallPercent(groupStates) };
  });

  return {
    overallPercent: overallPercent(states),
    revision1Count: count("revision_1_at"),
    revision2Count: count("revision_2_at"),
    test1Count: count("test_1_at"),
    test2Count: count("test_2_at"),
    subjects: subjectSummaries,
    groups: groupSummaries,
  };
}

function groupUnitStates(units:Awaited<ReturnType<typeof getHotProgressUnits>>){
  const grouped=new Map<string,ProgressState[]>();
  for(const unit of units){const list=grouped.get(unit.chapter_id)??[];list.push(stateFromRow(unit as unknown as ProgressRow));grouped.set(unit.chapter_id,list);}
  return grouped;
}
function statesForTrackedChapters(ids:string[],states:Map<string,ProgressState>,units:Map<string,ProgressState[]>){
  return [...new Set(ids)].flatMap(id=>units.get(id)??[states.get(id)??{...EMPTY_STATE}]);
}
function applyUnitRollups(states:Map<string,ProgressState>,grouped:Map<string,ProgressState[]>){
  for(const [id,children] of grouped)states.set(id,rollupStageState(states.get(id)??EMPTY_STATE,children));
}

function countStates(states: ProgressState[], key: keyof ProgressState) {
  return states.filter((state) => state[key]).length;
}

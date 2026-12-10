import "server-only";

import { getAcademicCatalog } from "@/lib/academic/query";
import { getStudentContext, selectionForAcademicQuery } from "@/lib/academic/student-context";
import { getHotProgressRows, getHotDashboardProgress, getHotProgressUnits } from "@/lib/data/d1/hot-screens";
import { rollupStageState } from "./rollup.mjs";
import { trackableRows } from "./tracked-rows.mjs";
import type { Database } from "@/lib/data/database.types";
import type {
  ProgressAnalytics,
  ProgressChapter,
  ProgressGroupSummary,
  ProgressHistoryItem,
  ProgressPageModel,
  ProgressReadyModel,
  ProgressState,
  ProgressSubjectSummary,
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

function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

function overallPercent(rows: ProgressState[]) {
  if (!rows.length) return 0;
  const achieved = rows.reduce((sum, row) => sum + Number(Boolean(row.completed_at)) + Number(Boolean(row.revision_1_at)) + Number(Boolean(row.revision_2_at)) + Number(Boolean(row.test_1_at)) + Number(Boolean(row.test_2_at)), 0);
  return percent(achieved, rows.length * 5);
}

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

function subjectSummary(chapters: ProgressChapter[]): ProgressSubjectSummary[] {
  const bySubject = new Map<string, ProgressChapter[]>();
  for (const chapter of chapters) bySubject.set(chapter.subjectId, [...(bySubject.get(chapter.subjectId) ?? []), chapter]);
  return [...bySubject.values()].map((items) => {
    const first = items[0];
    const states = items.map((item) => item.state);
    const completedCount = states.filter((state) => state.completed_at).length;
    const revisions = states.filter((state) => state.revision_1_at).length + states.filter((state) => state.revision_2_at).length;
    const tests = states.filter((state) => state.test_1_at).length + states.filter((state) => state.test_2_at).length;
    return {
      id: first.subjectId,
      title: first.subjectTitle,
      slug: first.subjectSlug,
      groupCode: first.groupCode,
      groupName: first.groupName,
      chapterCount: items.length,
      completedCount,
      completionPercent: percent(completedCount, items.length),
      revisionPercent: percent(revisions, items.length * 2),
      testPercent: percent(tests, items.length * 2),
      overallPercent: overallPercent(states),
    };
  });
}

function groupSummary(chapters: ProgressChapter[]): ProgressGroupSummary[] {
  const byGroup = new Map<string, ProgressChapter[]>();
  for (const chapter of chapters) byGroup.set(chapter.groupCode, [...(byGroup.get(chapter.groupCode) ?? []), chapter]);
  return [...byGroup.values()].map((items) => ({
    code: items[0].groupCode,
    name: items[0].groupName,
    chapterCount: items.length,
    completedCount: items.filter((item) => item.state.completed_at).length,
    overallPercent: overallPercent(items.map((item) => item.state)),
  }));
}

function buildAnalytics(chapters: ProgressChapter[], events: EventRow[], now = new Date()): ProgressAnalytics {
  const states = chapters.map((chapter) => chapter.state);
  const completedCount = states.filter((state) => state.completed_at).length;
  const revision1Count = states.filter((state) => state.revision_1_at).length;
  const revision2Count = states.filter((state) => state.revision_2_at).length;
  const test1Count = states.filter((state) => state.test_1_at).length;
  const test2Count = states.filter((state) => state.test_2_at).length;
  const weekStart = now.valueOf() - 7 * 86_400_000;
  const activeEvents = events.filter((event) => event.action === "set" && !event.undone_at && Date.parse(event.created_at) >= weekStart);
  const activeDays = new Set(activeEvents.map((event) => event.created_at.slice(0, 10)));
  return {
    chapterCount: chapters.length,
    completedCount,
    completionPercent: percent(completedCount, chapters.length),
    revision1Count,
    revision2Count,
    revisionPercent: percent(revision1Count + revision2Count, chapters.length * 2),
    test1Count,
    test2Count,
    testPercent: percent(test1Count + test2Count, chapters.length * 2),
    overallPercent: overallPercent(states),
    stagesAddedLast7Days: activeEvents.length,
    activeDaysLast7Days: activeDays.size,
    subjects: subjectSummary(chapters),
    groups: groupSummary(chapters),
  };
}

function groupLabel(groupChoice: string, groups: Array<{ code: string; name: string }>) {
  if (groupChoice === "both") return "Both groups";
  if (groupChoice === "not_applicable") return groups[0]?.name ?? "All papers";
  return groups.find((group) => group.code === groupChoice)?.name ?? groupChoice.replaceAll("_", " ");
}

export async function getProgressPageModel(subjectSlug?: string | null): Promise<ProgressPageModel> {
  const context = await getStudentContext();
  if (context.mode === "guest") return { mode: "guest" };
  const name = context.displayName;
  if (context.mode !== "ready" || !context.selection || !context.userId) return { mode: "setup", viewerName: name };
  const catalog = await getAcademicCatalog(selectionForAcademicQuery(context));
  const subjects = subjectSlug ? catalog.subjects.filter((subject) => subject.slug === subjectSlug) : catalog.subjects;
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
  return { mode: "ready", viewerName: name, levelName: catalog.selectedLevel.name, attemptKey: context.selection.attemptKey, groupLabel: groupLabel(context.selection.group, catalog.groups), chapters, units:subUnits, analytics: buildAnalytics(summaryChapters, hot.weeklyEvents as EventRow[]), history: (hot.events as EventRow[]).slice(0, 20).map((event) => ({ id: event.id, chapterId: event.chapter_id, chapterTitle: titleByChapter.get(event.chapter_id) ?? "Chapter", stage: event.stage as ProgressHistoryItem["stage"], action: event.action as ProgressHistoryItem["action"], createdAt: event.created_at, canUndo: event.action !== "undo" && !event.undone_at })) } satisfies ProgressReadyModel;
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

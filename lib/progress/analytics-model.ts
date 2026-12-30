import type { ProgressAnalytics, ProgressChapter, ProgressGroupSummary, ProgressState, ProgressSubjectSummary } from "./types";

type AnalyticsEvent = { action: string; undone_at: string | null; created_at: string };
export function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

export function overallPercent(rows: ProgressState[]) {
  if (!rows.length) return 0;
  const achieved = rows.reduce((sum, row) => sum + Number(Boolean(row.completed_at)) + Number(Boolean(row.revision_1_at)) + Number(Boolean(row.revision_2_at)) + Number(Boolean(row.test_1_at)) + Number(Boolean(row.test_2_at)), 0);
  return percent(achieved, rows.length * 5);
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

export function buildAnalytics(chapters: ProgressChapter[], events: AnalyticsEvent[], now = new Date()): ProgressAnalytics {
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


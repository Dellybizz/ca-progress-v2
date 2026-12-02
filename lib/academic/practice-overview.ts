import "server-only";

import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { getStudentContext, selectionForAcademicQuery } from "./student-context";
import { getAcademicCatalog } from "./query";
import { createStudentAnalytics } from "./student-data/service.mjs";
import { loadAttemptOptions } from "@/lib/auth/server";
import { getProgressDashboardSummary } from "@/lib/progress/service";

type QuestionRow = { id: string; revision: number; title: string; subject: string; chapter: string };
type NoteRow = { id: string; title: string; questionTitle: string | null };
const publishedQuestion = `
  JOIN question_versions q ON (q.question_id,q.revision)=(i.question_id,i.question_revision)
  JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
  AND b.reviewer_id IS NOT NULL
`;

async function getRequestedRevisions(user: string) {
  const { results } = await getD1RuntimeDatabase().prepare(`
    SELECT q.question_id AS id,q.revision,q.title,q.subject,q.chapter,z.due_at_ms AS dueAt
    FROM cp_question_revision_queue z JOIN question_versions q ON q.question_id=z.question_id
    JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
    WHERE z.user_id=? AND z.state='scheduled' AND z.due_at_ms<=? AND q.state='published' AND b.reviewer_id IS NOT NULL
      AND q.revision=(SELECT max(v.revision) FROM question_versions v
        JOIN cp_question_bank_versions bv ON (bv.question_id,bv.revision)=(v.question_id,v.revision)
        WHERE v.question_id=q.question_id AND v.state='published' AND bv.reviewer_id IS NOT NULL)
    ORDER BY z.due_at_ms,q.question_id`).bind(user,Date.now()).all<QuestionRow & {dueAt:number}>();
  return results ?? [];
}

export async function getPracticeOverview() {
  const context = await getStudentContext();
  const catalog = context.selection ? await getAcademicCatalog(selectionForAcademicQuery(context)) : null;
  const subjects = catalog?.subjects.filter(subject => context.subjectIds.includes(subject.id)) ?? [];
  const [attempts, data, progress] = await Promise.all([
    context.selection ? loadAttemptOptions() : [],
    context.userId ? readOverview(context.userId, context.timezone).catch(() => null) : null,
    context.userId && subjects.length ? getProgressDashboardSummary(context.userId, subjects.map(subject => {
      const group = catalog?.groups.find(item => item.id === subject.groupId);
      return { ...subject, groupCode: group?.code ?? "", groupName: group?.name ?? "",
        chapterIds: subject.chapters.map(chapter => chapter.id), chapterCount: subject.chapters.length };
    })).catch(() => null) : null,
  ]);
  const attemptLabel = attempts.find(option => option.key === context.selection?.attemptKey)?.label ?? context.selection?.attemptKey ?? null;
  return { context, subjects, attemptLabel, data, progress };
}

async function readOverview(user: string, timezone: string) {
  const db = getD1RuntimeDatabase();
  const analytics = createStudentAnalytics({ db });
  const [activity, resume, requested] = await Promise.all([
    analytics.readActivity({ id: user }, { mode: "practice", timezone }),
    db.prepare(`SELECT q.question_id AS id,q.revision,q.title,q.subject,q.chapter,s.id AS sessionId,i.ordinal,
      (SELECT COUNT(*) FROM cp_practice_session_items x WHERE x.user_id=s.user_id AND x.session_id=s.id) AS total,
      (SELECT COUNT(DISTINCT a.item_id) FROM cp_question_attempts a JOIN cp_practice_session_items x
       ON (x.id,x.user_id)=(a.item_id,a.user_id) WHERE x.user_id=s.user_id AND x.session_id=s.id AND a.kind='response') AS completed
      FROM cp_practice_sessions s JOIN cp_practice_session_items i ON (i.session_id,i.user_id)=(s.id,s.user_id)
      ${publishedQuestion}
      WHERE s.user_id=? AND s.state IN ('active','paused') AND q.state='published' AND EXISTS (
        SELECT 1 FROM cp_student_activity e
        LEFT JOIN cp_student_activity_voids v ON (v.event_id,v.user_id)=(e.event_id,e.user_id)
        WHERE e.user_id=s.user_id AND e.session_id=s.id AND e.mode='practice'
          AND e.kind='practice_started' AND v.event_id IS NULL)
      AND NOT EXISTS (SELECT 1 FROM cp_question_attempts a WHERE a.user_id=s.user_id AND a.item_id=i.id AND a.kind='response')
      ORDER BY s.created_at DESC,s.id DESC,i.ordinal LIMIT 1`).bind(user).first<QuestionRow & { total: number; completed: number; sessionId: string; ordinal: number }>(),
    getRequestedRevisions(user),
  ]);
  return { completed: activity.practice.uniqueQuestionsAttempted, accuracy: activity.practice.mcqAccuracy,
    revisionDue: new Set([...requested.map(item => item.id), ...activity.questions.filter(item => item.status === "needs_revision").map(item => item.questionId)]).size,
    streak: activity.practiceStreak, resume };
}

export async function getPracticeCollection(view: "revision" | "notes" | "bookmarks" | "history", questionId: string | null = null) {
  const context = await getStudentContext();
  if (!context.userId) return { guest: true, notes: [], questions: [] };
  const user = context.userId;
  const db = getD1RuntimeDatabase();
  const analytics = createStudentAnalytics({ db });
  if (view === "notes") {
    const { results } = await db.prepare(`SELECT n.id,n.title,MIN(q.title) AS questionTitle
      FROM cp_question_note_links l JOIN notes n ON (n.id,n.user_id)=(l.note_id,l.user_id)
      LEFT JOIN question_versions q ON q.question_id=l.question_id AND q.state='published'
      WHERE l.user_id=? AND (? IS NULL OR l.question_id=?)
      GROUP BY n.id,n.title ORDER BY MAX(n.updated_at) DESC LIMIT 50`).bind(user, questionId, questionId).all<NoteRow>();
    return { guest: false, notes: results ?? [], questions: [] };
  }
  if (view === "bookmarks") {
    const { results } = await db.prepare(`SELECT q.question_id AS id,q.revision,q.title,q.subject,q.chapter
      FROM cp_question_bookmarks a JOIN question_versions q ON q.question_id=a.question_id AND q.state='published'
      JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision) AND b.reviewer_id IS NOT NULL
      WHERE a.user_id=? AND q.revision=(SELECT MAX(v.revision) FROM question_versions v
        JOIN cp_question_bank_versions bv ON (bv.question_id,bv.revision)=(v.question_id,v.revision)
        WHERE v.question_id=q.question_id AND v.state='published' AND bv.reviewer_id IS NOT NULL)
      ORDER BY a.created_at DESC,a.question_id LIMIT 50`).bind(user).all<QuestionRow>();
    return { guest: false, notes: [], questions: results ?? [] };
  }
  const [{ questions }, requested] = await Promise.all([
    analytics.readActivity({ id: user }, { mode: "practice" }),
    view === "revision" ? getRequestedRevisions(user) : [],
  ]);
  const items = view === "revision"
    ? questions.filter(item => item.status === "needs_revision").sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0))
    : questions.filter(item => item.lastAttemptAt !== null).sort((a, b) => (b.lastAttemptAt ?? 0) - (a.lastAttemptAt ?? 0));
  const selected = items.slice(0, 30);
  const results = selected.length ? await db.batch<QuestionRow>(selected.map(item => db.prepare(`
    SELECT q.question_id AS id,q.revision,q.title,q.subject,q.chapter FROM question_versions q
    JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
    WHERE q.question_id=? AND q.revision=? AND q.state='published' AND b.reviewer_id IS NOT NULL
  `).bind(item.questionId, item.revision))) : [];
  const published = results.flatMap(result => result.results ?? []);
  if (view === "history") return { guest: false, notes: [], questions: published };
  const due = [...published.map(row=>({...row,dueAt:selected.find(item=>item.questionId===row.id&&item.revision===row.revision)?.dueAt??0})), ...requested];
  due.sort((a,b)=>a.dueAt-b.dueAt||b.revision-a.revision);
  const seen = new Set<string>();
  return { guest: false, notes: [], questions: due.filter(row=>{
    if(seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  }).slice(0,30) };
}

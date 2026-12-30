"use client";
import { motionScrollBehavior } from "../../lib/design/motion-policy.mjs";
import { useOfflineModel } from "@/components/offline/use-offline-model";

import { FormEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NotificationCenter } from "@/components/planner/notification-center";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { useStudentContext } from "@/components/academic/student-context-provider";
import { offlineMutationFetch } from "@/lib/offline/mutation";
import styles from "./planner-preview.module.css";
import type { TodayPlanItem } from "@/lib/smart-planner/types";
import type { PlannerReadyModel, PlannerTask, TaskKind, TaskScheduleMode } from "@/lib/planner/types";

function localInput(date = new Date(Date.now() + 60 * 60 * 1000)) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.valueOf() - offset).toISOString().slice(0, 16);
}
function localDateKey(date = new Date()) { const offset = date.getTimezoneOffset() * 60_000; return new Date(date.valueOf() - offset).toISOString().slice(0, 10); }
function sameDay(a: Date, b: Date) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function formatTaskSchedule(value: string) { return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(value)); }
function kindLabel(kind: TaskKind) { return kind === "class" ? "Class" : kind === "mock" ? "Mock" : kind === "personal" ? "Personal" : kind.charAt(0).toUpperCase() + kind.slice(1); }

const dateLabel = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function calendarDate(key: string) {
  return new Date(`${key}T12:00:00Z`);
}

function shiftDate(key: string, offset: number) {
  const date = calendarDate(key);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function PlannerClient({ model: serverModel, redesign = false, studyPlan, demo = false, onDemoSave }: {
  model: PlannerReadyModel;
  redesign?: boolean;
  demo?: boolean;
  onDemoSave?: () => void;
  studyPlan?: { date: string; items: TodayPlanItem[] } | null;
}) {
  const offlineModel = useOfflineModel("planner", serverModel);
  const [demoTasks,setDemoTasks] = useState(serverModel.tasks);
  const model = demo ? {...serverModel,tasks:demoTasks} : offlineModel;
  const router = useRouter();
  const context = useStudentContext();
  const defaultWhen = useMemo(() => localInput(), []);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [kind, setKind] = useState<TaskKind>("study");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [scheduleMode, setScheduleMode] = useState<TaskScheduleMode>("fixed");
  const [scheduledDate, setScheduledDate] = useState(defaultWhen.slice(0, 10));
  const [scheduledTime, setScheduledTime] = useState(defaultWhen.slice(11, 16));
  const [estimated, setEstimated] = useState(30);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const selectedSubject = model.subjects.find((subject) => subject.id === subjectId) ?? null;
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => localDateKey(today), [today]);
  const openTasks = model.tasks.filter((task) => task.status === "todo");
  const todayTasks = openTasks.filter((task) => task.scheduleMode === "flexible" ? task.targetDate === todayKey : sameDay(new Date(task.dueAt), today));
  const todayMinutes = todayTasks.reduce((sum, task) => sum + task.estimatedMinutes, 0);
  const completedCount = model.tasks.filter((task) => task.status === "done").length;
  const activeGoals = model.goals.filter((goal) => goal.status === "active").slice(0, 3);

  const dateFormat = useMemo(() => new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: model.timezone }), [model.timezone]);
  const scheduleFormat = useMemo(() => new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: model.timezone,
  }), [model.timezone]);
  const plannerToday = dateFormat.format(today);
  const [selectedDate, setSelectedDate] = useState(plannerToday);
  const [allTasks, setAllTasks] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const launchButton = useRef<HTMLButtonElement>(null);
  const firstDay = shiftDate(selectedDate, -((calendarDate(selectedDate).getUTCDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => shiftDate(firstDay, index));
  const tasksByDay = new Map<string, PlannerTask[]>();
  if (redesign) {
    for (const task of model.tasks) {
      const key = task.scheduleMode === "flexible" && task.targetDate ? task.targetDate : dateFormat.format(new Date(task.dueAt));
      const tasks = tasksByDay.get(key) ?? [];
      tasks.push(task);
      tasksByDay.set(key, tasks);
    }
  }
  const dayTasks = tasksByDay.get(selectedDate) ?? [];
  const weekTasks = week.flatMap((key) => tasksByDay.get(key) ?? []);
  const savedTaskIds = new Set((studyPlan ? tasksByDay.get(studyPlan.date) ?? [] : []).map((task) => task.id));
  const studyItems = studyPlan?.items.filter((item) =>
    (item.status === "planned" || item.status === "completed") &&
    !(item.sourceType === "task" && item.sourceId && savedTaskIds.has(item.sourceId))
  ) ?? [];
  const weekStudy = studyPlan && week.includes(studyPlan.date) ? studyItems : [];
  const agendaStudy = allTasks || selectedDate === studyPlan?.date ? studyItems : [];
  const weekDone = weekTasks.filter((task) => task.status === "done").length +
    weekStudy.filter((item) => item.status === "completed").length;
  const plannedMinutes = [...weekTasks, ...weekStudy].reduce((total, item) => total + item.estimatedMinutes, 0);

  function selectDay(date: string) {
    setSelectedDate(date);
    setAllTasks(false);
    if (!editingId && !editorOpen) setScheduledDate(date);
  }

  function openEditor() {
    setEditorOpen(true);
    window.requestAnimationFrame(() => titleInput.current?.focus());
  }

  function closeEditor() {
    resetForm();
    setEditorOpen(false);
    launchButton.current?.focus();
  }

  async function request(body: Record<string, unknown>) {
    if(demo){
      setDemoTasks(old=>{
        if(body.action==="delete")return old.filter(t=>t.id!==body.id);
        if(body.action==="toggle")return old.map(t=>t.id===body.id?{...t,status:body.done?"done":"todo",completedAt:body.done?new Date().toISOString():null}:t);
        const subject=model.subjects.find(s=>s.id===body.subjectId);const chapter=subject?.chapters.find(c=>c.id===body.chapterId);
        const task:PlannerTask={id:String(body.id??crypto.randomUUID()),title:String(body.title),notes:String(body.notes??"")||null,taskKind:body.taskKind as TaskKind,subjectId:subject?.id??null,chapterId:chapter?.id??null,subjectTitle:subject?.title??null,chapterTitle:chapter?.title??null,dueAt:String(body.dueAt),scheduleMode:body.scheduleMode as TaskScheduleMode,targetDate:typeof body.targetDate==="string"?body.targetDate:null,estimatedMinutes:Number(body.estimatedMinutes),status:"todo",completedAt:null};
        return body.action==="update"?old.map(t=>t.id===body.id?{...task,status:t.status,completedAt:t.completedAt}:t):[...old,task];
      });
      if (body.action !== "toggle") onDemoSave?.();
      return true;
    }
    setBusy(true); setError(null);
    try {
      const {response,queued} = await offlineMutationFetch(context.userId!, "/api/v1/planner/tasks", body);
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Task could not be saved.");
      if(!queued)router.refresh(); return true;
    } catch (err) { setError(err instanceof Error ? err.message : "Task could not be saved."); return false; }
    finally { setBusy(false); }
  }

  function resetForm() {
    setEditingId(null); setTitle(""); setNotes(""); setKind("study"); setSubjectId(""); setChapterId(""); setScheduleMode("fixed");
    setScheduledDate(defaultWhen.slice(0, 10)); setScheduledTime(defaultWhen.slice(11, 16)); setEstimated(30); setError(null);
  }

  function editTask(task: PlannerTask) {
    const scheduled = localInput(new Date(task.dueAt));
    setEditingId(task.id); setTitle(task.title); setNotes(task.notes ?? ""); setKind(task.taskKind); setSubjectId(task.subjectId ?? ""); setChapterId(task.chapterId ?? "");
    setScheduleMode(task.scheduleMode); setScheduledDate(task.targetDate ?? scheduled.slice(0, 10)); setScheduledTime(scheduled.slice(11, 16)); setEstimated(task.estimatedMinutes); setError(null);
    if (redesign) { openEditor(); return; }
    window.requestAnimationFrame(() => document.querySelector(".planner-add-card")?.scrollIntoView({ behavior: motionScrollBehavior(document), block: "start" }));
  }

  async function saveTask(event: FormEvent) {
    event.preventDefault();
    const scheduledAt = new Date(`${scheduledDate}T${scheduledTime}`);
    if (scheduleMode === "fixed" && Number.isNaN(scheduledAt.getTime())) { setError("Choose a valid date and time."); return; }
    const ok = await request({
      action: editingId ? "update" : "create", ...(editingId ? { id: editingId } : {}), title, notes, taskKind: kind,
      subjectId: subjectId || null, chapterId: chapterId || null,
      dueAt: scheduleMode === "fixed" ? scheduledAt.toISOString() : `${scheduledDate}T12:00:00.000Z`, scheduleMode,
      targetDate: scheduleMode === "flexible" ? scheduledDate : null, estimatedMinutes: estimated,
    });
    if (ok && redesign) {
      closeEditor();
      selectDay(scheduleMode === "fixed" ? dateFormat.format(scheduledAt) : scheduledDate);
    } else if (ok) resetForm();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const ok = await request({ action: "delete", id: deleteTarget.id });
    if (ok) { if (editingId === deleteTarget.id) { if (redesign) closeEditor(); else resetForm(); } setDeleteTarget(null); }
  }

  const editor = (
    <Card className={redesign ? styles.editor : "planner-add-card"} id={redesign ? "planner-preview-editor" : undefined}>
        <CardHeader title={editingId ? "Edit task" : "Add task"} action={editingId || redesign ? <button className="planner-edit-cancel" type="button" disabled={busy} onClick={redesign ? closeEditor : resetForm}>Cancel</button> : undefined}/>
        <CardBody><form className="phase6-form planner-form" onSubmit={saveTask}>
          <label className="planner-form__full"><span>Task</span><input ref={titleInput} required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Revise AS 10"/></label>
          <div className="planner-form__grid">
            <label><span>Type</span><select value={kind} onChange={(event) => setKind(event.target.value as TaskKind)}><option value="class">Class</option><option value="study">Study</option><option value="revision">Revision</option><option value="test">Test</option><option value="mock">Mock</option><option value="personal">Personal commitment</option><option value="other">Other</option></select></label>
            <label><span>Schedule</span><select value={scheduleMode} onChange={(event) => setScheduleMode(event.target.value as TaskScheduleMode)}><option value="fixed">Fixed time</option><option value="flexible">Flexible study</option></select></label>
            <label><span>Subject</span><select value={subjectId} onChange={(event) => { setSubjectId(event.target.value); setChapterId(""); }}><option value="">General</option>{model.subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.title}</option>)}</select></label>
            <label><span>Chapter</span><select disabled={!selectedSubject} value={chapterId} onChange={(event) => setChapterId(event.target.value)}><option value="">No chapter</option>{selectedSubject?.chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.number}. {chapter.title}</option>)}</select></label>
            <label><span>Minutes</span><input type="number" min="1" max="720" value={estimated} onChange={(event) => setEstimated(Number(event.target.value))}/></label>
          </div>
          <div className="planner-schedule"><div className="planner-schedule__grid">
            <label><span>{scheduleMode === "fixed" ? "Scheduled for date" : "Flexible target date"}</span><input type="date" required value={scheduledDate} onChange={(event) => setScheduledDate(event.target.value)}/></label>
            {scheduleMode === "fixed" ? <label><span>{redesign ? "Time (device time zone)" : "Time"}</span><input type="time" required value={scheduledTime} onChange={(event) => setScheduledTime(event.target.value)}/></label> : <p>Today will place this work around fixed classes, tests and personal commitments.</p>}
          </div></div>
          <label><span>Notes <em>optional</em></span><textarea maxLength={4000} value={notes} onChange={(event) => setNotes(event.target.value)} rows={2}/></label>
          {error ? <div className="phase6-inline-error">{error}</div> : null}
          <button disabled={busy} className="ui-button ui-button--primary planner-add-button" type="submit">{busy ? "Saving…" : editingId ? "Save changes" : "Add task"}</button>
        </form></CardBody>
      </Card>
  );
  const taskRow = (task: PlannerTask) => (
    <article key={task.id} className={`phase6-task planner-task phase6-task--${task.status}`}>
          <div className="planner-task__content"><div className="phase6-task-title"><strong>{task.title}</strong><span className={`phase6-kind phase6-kind--${task.taskKind}`}>{kindLabel(task.taskKind)}</span></div>
            <p>{task.chapterTitle ?? task.subjectTitle ?? "General"} · {task.estimatedMinutes} min · {task.scheduleMode === "flexible" ? `${task.targetDate ?? "No date"} · flexible` : redesign ? scheduleFormat.format(new Date(task.dueAt)) : formatTaskSchedule(task.dueAt)}</p>{task.notes ? <small>{task.notes}</small> : null}</div>
          <div className="planner-task__actions" aria-label={`Actions for ${task.title}`}><button className="planner-task-action planner-task-action--complete" type="button" disabled={busy} onClick={() => void request({ action: "toggle", id: task.id, done: task.status !== "done" })}>{task.status === "done" ? "Reopen" : "Complete"}</button><button className="planner-task-action" type="button" disabled={busy} onClick={() => editTask(task)}>Edit</button><button className="planner-task-action planner-task-action--delete" type="button" disabled={busy} onClick={() => setDeleteTarget({ id: task.id, title: task.title })}>Delete</button></div>
        </article>
  );
  const agenda = allTasks ? model.tasks : dayTasks;

  return <>
    {redesign ? (
      <>
        <section className={styles.week} aria-label="Week planner">
          <header className={styles.weekHeader}>
            <div>
              <p>Weekly schedule</p>
              <h2>{shortDate.formatRange(calendarDate(firstDay), calendarDate(week[6]))}</h2>
            </div>
            <div className={styles.controls}>
              <button type="button" className="ui-button ui-button--secondary" aria-label="Previous week" onClick={() => selectDay(shiftDate(selectedDate, -7))}>←</button>
              <button type="button" className="ui-button ui-button--secondary" onClick={() => selectDay(plannerToday)}>This week</button>
              <button type="button" className="ui-button ui-button--secondary" aria-label="Next week" onClick={() => selectDay(shiftDate(selectedDate, 7))}>→</button>
            </div>
          </header>
          <div className={styles.days}>
            {week.map((key) => {
              const date = calendarDate(key);
              const count = (tasksByDay.get(key)?.length ?? 0) + (key === studyPlan?.date ? studyItems.length : 0);
              return (
                <button type="button" key={key} aria-pressed={!allTasks && key === selectedDate}
                  aria-current={key === plannerToday ? "date" : undefined}
                  aria-label={`${dateLabel.format(date)}, ${count} ${count === 1 ? "task" : "tasks"}`}
                  onClick={() => selectDay(key)}>
                  <span>{dayLabel.format(date)}</span><strong>{date.getUTCDate()}</strong>
                  <small>{count || "—"}<span className={styles.taskUnit}>{count ? (count === 1 ? " task" : " tasks") : ""}</span></small>
                </button>
              );
            })}
          </div>
        </section>
        <div className={styles.workspace}>
          <section className={styles.agenda} aria-label="Task agenda">
            <header className={styles.agendaHeader}>
              <div><p>{allTasks ? "Agenda" : selectedDate === plannerToday ? "Today’s agenda" : "Daily agenda"}</p>
              <h2 aria-live="polite">{allTasks ? "All tasks" : dateLabel.format(calendarDate(selectedDate))}</h2></div>
              <div className={styles.controls}>
                <button type="button" className="ui-button ui-button--secondary" aria-pressed={allTasks} onClick={() => setAllTasks(!allTasks)}>{allTasks ? "Selected day" : "All tasks"}</button>
                <button ref={launchButton} type="button" className="ui-button ui-button--primary" aria-expanded={editorOpen} aria-controls={editorOpen ? "planner-preview-editor" : undefined} disabled={busy} onClick={() => {
                  if (!editorOpen) setScheduledDate(selectedDate);
                  openEditor();
                }}><Icon name="plus" size={17}/> Add task</button>
              </div>
            </header>
            {editorOpen && editor}
            {error && (!editorOpen || deleteTarget) && <p className="phase6-inline-error" role="alert">{error}</p>}
            {agenda.length > 0 && <div className={styles.tasks}>{agenda.map(taskRow)}</div>}
            {agendaStudy.length > 0 && (
              <section className={styles.study} aria-label="Today’s study plan">
                <header><h3>Today’s study plan</h3><Link className="ui-text-link" href="/planner/today-preview">Open Today</Link></header>
                <ul>
                  {agendaStudy.map((item) => (
                    <li key={item.id}>
                      <Icon name={item.status === "completed" ? "check" : "clock"} size={18} />
                      <div><strong>{item.displayTitle ?? item.title}</strong><small>{[item.subjectTitle, `${item.estimatedMinutes} min`, item.status === "completed" ? "Completed" : null].filter(Boolean).join(" · ")}</small></div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {studyPlan === null && (selectedDate === plannerToday || allTasks) && (
              <p className={styles.studyStatus}>Today’s study plan is temporarily unavailable. <Link className="ui-text-link" href="/planner/today-preview">Open Today</Link></p>
            )}
            {agenda.length === 0 && agendaStudy.length === 0 && (
              <div className={styles.empty}><Icon name="calendar" size={22}/><strong>{allTasks ? "No tasks yet" : "Nothing scheduled for this day"}</strong></div>
            )}
          </section>
          <aside className={styles.side} aria-label="Planning overview">
            <section className={styles.panel}>
              <h2>Week at a glance</h2>
              <dl>
                <div><dt>Scheduled</dt><dd>{weekTasks.length + weekStudy.length}</dd></div>
                <div><dt>Completed</dt><dd>{weekDone}</dd></div>
                <div><dt>Planned time</dt><dd>{plannedMinutes} min</dd></div>
              </dl>
            </section>
            <section className={styles.panel}>
              <h2>Active goals</h2>
              {activeGoals.length ? activeGoals.map((goal) => (
                <div key={goal.id} className={styles.goal}>
                  <div><strong>{goal.title}</strong><span>{goal.progressPercent}%</span></div>
                  <progress value={goal.progressPercent} max={100} aria-label={goal.title}/>
                </div>
              )) : <p>No active goals</p>}
              <Link href="/goals" className="ui-text-link">View goals</Link>
            </section>
            {!demo&&<details className={styles.panel}><summary>Notifications</summary><NotificationCenter notifications={model.notifications} preferences={model.notificationPreferences} /></details>}
          </aside>
        </div>
      </>
    ) : (
    <div className="phase6-planner-layout planner-layout">
      <section className="phase6-metric-strip phase6-metric-strip--planner planner-summary" aria-label="Today's plan summary">
        <Card><CardBody><Icon name="calendar"/><span><strong>{todayTasks.length}</strong><small>Tasks today</small></span></CardBody></Card>
        <Card><CardBody><Icon name="clock"/><span><strong>{todayMinutes}m</strong><small>Planned time</small></span></CardBody></Card>
        <Card><CardBody><Icon name="check"/><span><strong>{completedCount}</strong><small>Completed</small></span></CardBody></Card>
        <Card><CardBody><Icon name="target"/><span><strong>{model.countdown.periodStatus === "exam_period" ? "Exam period" : model.countdown.periodStatus === "completed" ? "Exam completed" : model.countdown.daysRemaining ?? "—"}</strong><small>{model.countdown.periodStatus === "upcoming" ? `Days to ${model.countdown.attemptLabel ?? "attempt"}` : model.countdown.periodStatus === "unavailable" ? "Attempt date unavailable" : model.countdown.attemptLabel ?? "Selected attempt"}</small></span></CardBody></Card>
      </section>

      {editor}

      <Card className="planner-tasks-card"><CardHeader title="Today’s tasks" action={<Link href="/calendar" className="ui-text-link">Calendar</Link>}/><CardBody>
        {model.tasks.length ? <div className="phase6-task-list">{model.tasks.map((task) => taskRow(task))}</div> : <div className="phase6-empty planner-empty"><span className="planner-empty__icon"><Icon name="calendar" size={22}/></span><strong>Your day is clear</strong><p>Add a task to start building today’s study plan.</p></div>}
      </CardBody></Card>

      <Card><CardHeader title="Goal progress" description="The same recorded goal progress is used by Today and Analytics."/><CardBody>{activeGoals.length ? <div className="phase6-goal-list">{activeGoals.map((goal) => <article className="phase6-goal" key={goal.id}><div><strong>{goal.title}</strong><p>{goal.currentValue}/{goal.targetValue} {goal.targetUnit} · {goal.progressPercent}%</p></div></article>)}</div> : <p>No active goals yet.</p>}</CardBody></Card>
      {!demo&&<NotificationCenter notifications={model.notifications} preferences={model.notificationPreferences}/>}

      <nav className="planner-mobile-links" aria-label="Planner pages"><Link href="/planner/today"><Icon name="sparkles" size={18}/><span><strong>Today Plan</strong><small>See today’s study plan</small></span><Icon name="chevron" size={16}/></Link><Link href="/calendar"><Icon name="calendar" size={18}/><span><strong>Calendar</strong><small>See tasks by date</small></span><Icon name="chevron" size={16}/></Link></nav>
    </div>
    )}

    {deleteTarget ? <div className="planner-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target && !busy) setDeleteTarget(null); }}><div className="planner-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="planner-delete-title" aria-describedby="planner-delete-description"><span className="planner-delete-dialog__icon"><Icon name="close" size={20}/></span><div className="planner-delete-dialog__copy"><h2 id="planner-delete-title">Delete task?</h2><p id="planner-delete-description"><strong>{deleteTarget.title}</strong> will be removed from your plan.</p></div><div className="planner-delete-dialog__actions"><button className="ui-button ui-button--secondary" type="button" disabled={busy} onClick={() => setDeleteTarget(null)}>Keep task</button><button className="ui-button planner-delete-confirm" type="button" disabled={busy} onClick={() => void confirmDelete()}>{busy ? "Deleting…" : "Delete task"}</button></div></div></div> : null}
  </>;
}

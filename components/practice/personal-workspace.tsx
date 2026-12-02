"use client";

import Link from "next/link";
import {useState} from "react";
import {Icon} from "@/components/ui/icon";
import {questionHref} from "./destinations";
import type {PracticeNoteCard,PracticeSessionCard} from "@/lib/academic/practice-player/workspace-data.mjs";
import styles from "./workspace.module.css";

const date=(value:string)=>new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value.includes("T")?value:value.replace(" ","T")+"Z"));
const filters=[["all","All notes"],["typed","Typed"],["handwritten","Handwritten"],["bookmarked","Bookmarked"]] as const;

export function PracticeNotes({notes,question}:{notes:PracticeNoteCard[];question?:string}) {
  const [query,setQuery]=useState(""),[subject,setSubject]=useState(""),[chapter,setChapter]=useState("");
  const [kind,setKind]=useState<(typeof filters)[number][0]>("all");
  const scoped=question?notes.filter(note=>note.questionId===question):notes;
  const subjects=[...new Set(scoped.flatMap(note=>note.subject?[note.subject]:[]))].sort();
  const chapters=[...new Set(scoped.flatMap(note=>note.chapter&&(!subject||note.subject===subject)?[note.chapter]:[]))].sort();
  const matches=scoped.filter(note=>(!subject||note.subject===subject)&&(!chapter||note.chapter===chapter)&&
    (kind==="all"||(kind==="typed"&&note.noteId)||(kind==="handwritten"&&note.attachments)||(kind==="bookmarked"&&note.bookmarked))&&
    [note.title,note.excerpt,note.subject,note.chapter].some(value=>value?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
  return <section className={styles.surface}>
    <header><div><h1>My Practice Notes</h1><p>Your written answers and working notes.</p></div><Link href="/notes"><Icon name="notes" size={17}/> Open Notes</Link></header>
    {question&&<Link href="/practice/notes">Show all questions</Link>}
    <label className={styles.search}><Icon name="search" size={18}/><input aria-label="Search practice notes" value={query}
      onChange={event=>setQuery(event.target.value)} placeholder="Search answers and notes…"/></label>
    <div className={styles.filters}>{filters.map(([value,label])=><button key={value} type="button" aria-pressed={kind===value} onClick={()=>setKind(value)}>{label}</button>)}</div>
    <div className={styles.filters}>
      <label>Subject <select value={subject} onChange={event=>{setSubject(event.target.value);setChapter("");}}><option value="">All subjects</option>{subjects.map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Chapter <select value={chapter} onChange={event=>setChapter(event.target.value)}><option value="">All chapters</option>{chapters.map(value=><option key={value}>{value}</option>)}</select></label>
    </div>
    {matches.length===0&&<p className={styles.empty}>{scoped.length?"No saved work matches these filters.":"No question-linked work saved yet."}</p>}
    {matches.map(note=>{
      const player=note.sessionId?`/practice/session/${note.sessionId}?question=${note.ordinal}${note.noteId?"":"&work=upload"}`:null;
      const href=player??(note.revision?questionHref(note.questionId,note.revision):null);
      return <article className={styles.card} key={`${note.questionId}:${note.noteId??note.sessionId+":"+note.ordinal}`}>
        <div className={styles.identity}><Icon name={note.noteId?"notes":"image"} size={20}/><div><h2>{note.title}</h2><p>{[note.subject,note.chapter].filter(Boolean).join(" · ")}</p></div></div>
        {note.excerpt&&<p>{note.excerpt}</p>}
        <p className={styles.meta}>{[note.marksHalf!=null?`${note.marksHalf/2} marks`:null,note.noteId?"Typed work":null,
          note.attachments?`${note.attachments} private ${note.attachments===1?"file":"files"}`:null].filter(Boolean).join(" · ")}</p>
        <div className={styles.cardFooter}><small>{note.noteId?`Edited ${date(note.updated)}`:`Session from ${date(note.updated)}`}</small><div>
          {note.noteId&&<Link href={`/notes/${encodeURIComponent(note.noteId)}?from=practice`}>Continue editing</Link>}
          {href&&<Link href={href}>Open question <Icon name="chevron" size={14}/></Link>}
        </div></div>
      </article>;
    })}
    <p className={styles.meta}>Typed work is saved in CA Progress Notes.</p>
  </section>;
}

export function PracticeHistory({sessions}:{sessions:PracticeSessionCard[]}) {
  return <section className={styles.surface}><header><div><h1>Practice History</h1><p>Resume unfinished sessions or review completed work.</p></div></header>
    {!sessions.length&&<p className={styles.empty}>You haven’t saved a Practice session yet. <Link href="/practice/question-bank">Browse questions</Link></p>}
    {sessions.map(session=><article className={styles.card} key={session.id} data-state={session.state}>
      <div className={styles.cardHeading}><div><h2>{session.chapter}</h2><p>{session.subject}</p></div><small>{session.state==="active"?"In progress":session.state==="paused"?"Paused":"Completed"}</small></div>
      <progress aria-label="Completed questions" value={session.completed} max={session.total}/>
      <div className={styles.cardHeading}><small>{session.completed}/{session.total} completed</small><small>{date(session.created)}</small></div>
      <Link className={styles.sessionAction} href={`/practice/session/${session.id}`}>{session.state==="completed"?"Review session":session.state==="paused"?"Open paused session":"Resume practice"}</Link>
    </article>)}
  </section>;
}

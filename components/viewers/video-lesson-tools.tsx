'use client';
import {useState} from 'react';
import type {VideoLesson} from '@/lib/resources/video-lesson';
function timestamp(n:number){const t=Math.floor(n),s=String(t%60).padStart(2,'0'),m=Math.floor(t/60)%60;return t>=3600?Math.floor(t/3600)+':'+String(m).padStart(2,'0')+':'+s:m+':'+s;}
export function VideoLessonTools({lesson,available,jump}:{lesson:VideoLesson;available:boolean;jump:(time:number)=>void}){
 const [language,setLanguage]=useState(lesson.tracks[0]?.language??''),[query,setQuery]=useState(''),[count,setCount]=useState(80);
 const active=lesson.tracks.find(t=>t.language===language)??lesson.tracks[0];
 const filtered=active?.cues.filter(c=>c.text.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))??[];
 if(!lesson.chapters.length&&!active)return null;
 return <div className="ca-video-lesson-tools">
 {lesson.chapters.length>0&&<section className="ca-watch-description"><h2>Chapters</h2><div className="ca-video-chapter-list">{lesson.chapters.map(c=><button type="button" key={c.start} disabled={!available} onClick={()=>jump(c.start)}><time>{timestamp(c.start)}</time><span>{c.title}</span></button>)}</div></section>}
 {active&&<section className="ca-watch-description"><h2>Transcript</h2><div className="ca-video-transcript-filter"><label>Language<select value={active.language} onChange={event=>{setLanguage(event.target.value);setCount(80);}}>{lesson.tracks.map(t=><option key={t.language} value={t.language}>{t.label}</option>)}</select></label><label>Find in transcript<input value={query} maxLength={120} placeholder="Search spoken content" onChange={event=>{setQuery(event.target.value);setCount(80);}}/></label></div>
 <div className="ca-video-transcript-list">{filtered.slice(0,count).map((cue,index)=><button type="button" key={cue.start+':'+index} disabled={!available} onClick={()=>jump(cue.start)}><time>{timestamp(cue.start)}</time><span>{cue.text}</span></button>)}</div>
 {!filtered.length&&<p>No matching transcript entries.</p>}{filtered.length>count&&<button className="ui-button ui-button--secondary" type="button" onClick={()=>setCount(value=>value+80)}>Show more</button>}</section>}
 </div>;
}

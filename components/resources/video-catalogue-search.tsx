'use client';
import {useRouter} from 'next/navigation';
import {useState,useTransition} from 'react';
import {Icon} from '@/components/ui/icon';
import {normalizeVideoSearch,videoCatalogueHref,type VideoLibraryFilters} from '@/lib/resources/video-catalogue';
import type {VideoFacet} from '@/lib/resources/published-videos';
type SubjectOption=Pick<VideoFacet,'subject_id'|'subject_title'|'course_id'|'course_title'>;
function options(rows:{id:string|null;title:string|null}[]){return [...new Map(rows.filter((r):r is {id:string;title:string}=>Boolean(r.id&&r.title)).map(r=>[r.id,r.title])).entries()];}
export function VideoCatalogueSearch({initialQuery,filters,facets,subjects}:{initialQuery:string;filters:VideoLibraryFilters;facets:VideoFacet[];subjects:SubjectOption[]}){
 const router=useRouter(),[value,setValue]=useState(initialQuery),[course,setCourse]=useState(filters.course),[subject,setSubject]=useState(filters.subject),[chapter,setChapter]=useState(filters.chapter),[pending,startTransition]=useTransition();
 const courseOptions=options(subjects.map(r=>({id:r.course_id,title:r.course_title}))),subjectOptions=options(subjects.filter(r=>!course||r.course_id===course).map(r=>({id:r.subject_id,title:r.subject_title}))),chapterOptions=options(facets.filter(r=>(!course||r.course_id===course)&&(!subject||r.subject_id===subject)).map(r=>({id:r.chapter_id,title:r.chapter_title})));
 return <form className="ca-video-library-filter" action="/resources/videos" method="get" role="search" onSubmit={event=>{event.preventDefault();startTransition(()=>router.push(videoCatalogueHref(normalizeVideoSearch(value),undefined,{...filters,course,subject,chapter})));}}>
  <input type="hidden" name="mode" value={filters.mode}/>
  <div className="ca-video-search"><label className="ca-video-search-field"><Icon name="search" size={19}/><input name="q" aria-label="Search published videos" placeholder="Search lectures, topics or educators" maxLength={120} value={value} onChange={event=>setValue(event.target.value)}/></label><button type="submit" disabled={pending}>{pending?'Searching…':'Search'}</button></div>
  <div className="ca-video-filter-fields">
   <label>Course<select name="course" value={course} onChange={e=>{setCourse(e.target.value);setSubject('');setChapter('');}}><option value="">All courses</option>{courseOptions.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <label>Subject<select name="subject" value={subject} onChange={e=>{setSubject(e.target.value);setChapter('');}}><option value="">All subjects</option>{subjectOptions.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <label>Chapter<select name="chapter" value={chapter} onChange={e=>setChapter(e.target.value)}><option value="">All chapters</option>{chapterOptions.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <button type="submit" className="ca-video-filter-apply" disabled={pending}>Apply filters</button>
   {(filters.course||filters.subject||filters.chapter||initialQuery)&&<button className="ca-video-filter-reset" type="button" onClick={()=>{setValue('');setCourse('');setSubject('');setChapter('');startTransition(()=>router.push(videoCatalogueHref('',undefined,{mode:filters.mode,course:'',subject:'',chapter:''})));}}>Reset</button>}
  </div>
 </form>;
}

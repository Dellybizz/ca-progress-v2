'use client';

import {useEffect,useRef,useState} from 'react';
import {Icon,type IconName} from '@/components/ui/icon';
import type {Material} from '@/lib/resources/material-rows';
import styles from './academic-catalogue.module.css';

type Facet=Pick<Material,'level'|'group'|'subject'|'attempt'|'series'|'chapters'|'topics'>;
type Filters=Record<string,string>;
const courses=[['foundation','Foundation'],['intermediate','Intermediate'],['final','Final']];
const extraKeys=['group','attempt','series','chapter','topic'] as const;
const unique=(values:string[])=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b));

function FilterGlyph(){
 return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
  <path d="M3 4h18v2l-7 7v6l-4 2v-8L3 6z"/>
 </svg>;
}

export function MobileResourceFilters({filters,defaultLevel,facets}:{filters:Filters;defaultLevel:string;facets:Facet[]}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [query,setQuery]=useState(filters.q);
 const [draft,setDraft]=useState(filters);
 const count=extraKeys.filter(key=>Boolean(filters[key])).length+Number(filters.level!==defaultLevel)+Number(Boolean(filters.sort&&filters.sort!=='newest'));
 useEffect(()=>{
  const mobile=window.matchMedia('(max-width:700px)');
  const closeOnDesktop=()=>{if(!mobile.matches)dialog.current?.close();};
  mobile.addEventListener('change',closeOnDesktop);
  return ()=>mobile.removeEventListener('change',closeOnDesktop);
 },[]);
 const rows=facets.filter(row=>draft.level==='all'||row.level===draft.level);
 const groups=unique(rows.map(row=>row.group));
 const matching=rows.filter(row=>(!draft.group||row.group===draft.group)&&(!draft.subject||row.subject===draft.subject));
 const attempts=unique(matching.map(row=>row.attempt));
 const detailRows=matching.filter(row=>!draft.attempt||row.attempt===draft.attempt);
 const series=unique(detailRows.flatMap(row=>row.series?[String(row.series)]:[])).sort((a,b)=>Number(a)-Number(b));
 const chapters=unique(detailRows.flatMap(row=>row.chapters));
 const topics=unique(detailRows.flatMap(row=>draft.chapter&&!row.chapters.includes(draft.chapter)?[]:row.topics));
 const reset=()=>{
  const subject=facets.some(row=>row.level===defaultLevel&&row.subject===filters.subject)?filters.subject:'';
  setDraft({...filters,level:defaultLevel,subject,group:'',attempt:'',series:'',chapter:'',topic:'',sort:'newest'});
 };
 const pickScope=(level:string,group:string)=>{
  const subject=facets.some(row=>(level==='all'||row.level===level)&&(!group||row.group===group)&&row.subject===draft.subject)?draft.subject:'';
  setDraft({...draft,level,group,subject,attempt:'',series:'',chapter:'',topic:''});
 };
 const select=(key:string,label:string,icon:IconName,placeholder:string,options:string[])=><label className={styles.filterRow}>
  <span><Icon name={icon} size={20}/>{label}</span>
  <select name={key} value={draft[key]||''} onChange={event=>{
   const changes:Filters=key==='attempt'?{series:'',chapter:'',topic:''}:key==='chapter'?{topic:''}:{};
   setDraft({...draft,...changes,[key]:event.target.value});
  }}>
   {placeholder&&<option value="">{placeholder}</option>}
   {draft[key]&&!options.includes(draft[key])&&<option value={draft[key]}>{draft[key]}</option>}
   {options.map(value=><option key={value} value={value}>{key==='series'?'Series '+value:key==='sort'?(({newest:'Newest first',oldest:'Oldest first',title:'Title A–Z'} as Record<string,string>)[value]??value):value}</option>)}
  </select>
 </label>;
 const segments=(key:string,value:string,options:string[][],onChange:(value:string)=>void)=><div className={styles.segments}>
  {options.map(([id,label])=><label key={id}>
   <input type="radio" name={key} value={id} checked={id===value} onChange={()=>onChange(id)}/><span>{label}</span>
  </label>)}
 </div>;
 return <div className={styles.mobileFilters}>
  <div className={styles.mobileSearchRow}>
   <form className={styles.search} action="/resources" role="search">
    {Object.entries(filters).filter(([key,value])=>key!=='q'&&value).map(([key,value])=><input key={key} type="hidden" name={key} value={value}/>)}
    <button type="submit" aria-label="Search"><Icon name="search" size={19}/></button>
    <input type="search" name="q" value={query} onChange={event=>setQuery(event.target.value)} maxLength={160}
     aria-label="Search academic materials" placeholder="Search academic materials…"/>
   </form>
   <button type="button" className={styles.filterTrigger} onClick={()=>{setDraft(filters);dialog.current?.showModal();}}>
    <FilterGlyph/> Filters {count>0&&<span className={styles.filterCount} aria-label={count+' active filters'}>{count}</span>}
   </button>
  </div>
  <dialog ref={dialog} className={styles.filterSheet} aria-labelledby="mobile-resource-filter-title"
   onClick={event=>{if(event.target===event.currentTarget)dialog.current?.close();}}>
   <form action="/resources" className={styles.sheetForm}>
    <input type="hidden" name="category" value={filters.category}/>
    <input type="hidden" name="subject" value={draft.subject}/>
    <input type="hidden" name="q" value={query}/>
    <div className={styles.sheetHeader}>
     <button type="button" className={styles.sheetHandle} aria-label="Close filters" onClick={()=>dialog.current?.close()}/>
     <h2 id="mobile-resource-filter-title"><span><FilterGlyph/></span>Filters</h2>
     <button type="button" className={styles.sheetReset} onClick={reset}><Icon name="redo" size={17}/>Reset</button>
    </div>
    <div className={styles.sheetFields}>
     <fieldset className={styles.filterRow} aria-label="Course">
      <span><Icon name="book" size={20}/>Course</span>
      {segments('level',draft.level,draft.level==='all'?[['all','All'],...courses]:courses,value=>pickScope(value,''))}
     </fieldset>
     {groups.length>0&&<fieldset className={styles.filterRow} aria-label="Group">
      <span><Icon name="community" size={20}/>Group</span>
      {segments('group',draft.group,[['','All groups'],...groups.map(value=>[value,value])],value=>pickScope(draft.level,value))}
     </fieldset>}
     {select('attempt','Attempt','calendar','All attempts',attempts)}
     {select('chapter','Chapter','layers','All chapters',chapters)}
     {(series.length>0||draft.series)&&select('series','MTP series','tests','All series',series)}
     {(topics.length>0||draft.topic)&&select('topic','Topic','target','All topics',topics)}
     {select('sort','Sort by','chart','',['newest','oldest','title'])}
    </div>
    <div className={styles.sheetActions}>
     <button type="submit" className={styles.sheetApply}><Icon name="check" size={21}/>Apply Filters</button>
     <button type="button" className={styles.sheetResetBottom} onClick={reset}>Reset Filters</button>
    </div>
   </form>
  </dialog>
 </div>;
}

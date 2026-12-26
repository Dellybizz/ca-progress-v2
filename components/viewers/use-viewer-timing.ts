'use client';

import {useEffect,useRef} from 'react';

type Media = 'pdf' | 'word' | 'spreadsheet' | 'photo' | 'video' | 'resource';
type Milestone = 'authorization' | 'source' | 'first-content' | 'controls' | 'page-opened' | 'playable-frame' | 'cached-cover-shown' | 'thumbnail-visible' | 'parallel-start' | 'engine-loaded' | 'bytes-ready' | 'error';
type MilestoneState = Partial<Record<Milestone, boolean>>;

let nextAttempt = 0;
const prefix = 'ca-viewer:';
const retainedMeasures = 300;
let reportToConsole = false;

export function enableViewerTimingDiagnostics(){
 reportToConsole ||= new URLSearchParams(window.location.search).get('viewerTiming')==='1';
}

/** Browser User Timing entries contain only media, phase and a page-local attempt number. */
export function useViewerTiming(media:Media, attempt:number, milestones:MilestoneState, identity?:string){
 const sample = useRef<{attempt:number;identity?:string;id:number;start:number;seen:Set<string>}|null>(null);
 useEffect(()=>{
  if(!sample.current||sample.current.attempt!==attempt||sample.current.identity!==identity){
   sample.current={attempt,identity,id:++nextAttempt,start:performance.now(),seen:new Set()};
   enableViewerTimingDiagnostics();
  }
  const {id,start,seen}=sample.current;
  let recorded=false;
  for(const [phase,reached] of Object.entries(milestones)){
   if(!reached||seen.has(phase))continue;
   seen.add(phase);
   const measure=performance.measure(`${prefix}${media}:${phase}:${id}`,{start,end:performance.now()});
   if(reportToConsole)console.info(`${measure.name} ${Math.round(measure.duration)}ms`);
   recorded=true;
  }
  if(!recorded)return;
  const entries=performance.getEntriesByType('measure').filter(entry=>entry.name.startsWith(prefix));
  for(const entry of entries.slice(0,Math.max(0,entries.length-retainedMeasures)))performance.clearMeasures(entry.name);
 },[media,attempt,identity,milestones]);
}

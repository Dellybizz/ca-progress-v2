'use client';
import {useSyncExternalStore} from 'react';
import {ResourceLibrary} from './resource-library';
import {CuratedLibrary} from './curated-library';
import type {ResourceLibraryReady} from '@/lib/resources/types';
import {resourceTab,type ResourceTab} from '@/lib/resources/navigation';
const subscribe=(update:()=>void)=>{window.addEventListener('popstate',update);window.addEventListener('ca-files-navigation',update);return()=>{window.removeEventListener('popstate',update);window.removeEventListener('ca-files-navigation',update);};};
export function ResourceCollections({model,initialTab,initialAcademicContext,initialOfficialContext,initialLevel}:{model:ResourceLibraryReady;initialTab:ResourceTab;initialAcademicContext?:{subjectId?:string;chapterId?:string};initialOfficialContext?:{subject?:string;type?:string};initialLevel?:string}){
 const tab=useSyncExternalStore(subscribe,()=>resourceTab(new URLSearchParams(window.location.search).get('tab')??initialTab),()=>initialTab);
 return <div className="fm-collection-canvas" data-resource-collections>{tab==='icai'?<CuratedLibrary initialLevel={initialLevel} initialCategory={initialOfficialContext?.type}/>:<ResourceLibrary key={tab} model={model} initialTab={tab} hideTabs initialAcademicContext={initialAcademicContext}/>}</div>;
}

'use client';
import {useRouter} from 'next/navigation';
import {useState,useTransition} from 'react';
import {Icon} from '@/components/ui/icon';
import {normalizeVideoSearch,videoCatalogueHref} from '@/lib/resources/video-catalogue';
export function VideoCatalogueSearch({initialQuery}:{initialQuery:string}){
 const router=useRouter(),[value,setValue]=useState(initialQuery),[pending,startTransition]=useTransition();
 return <form className="ca-video-search" action="/resources/videos" method="get" role="search" onSubmit={event=>{event.preventDefault();startTransition(()=>router.push(videoCatalogueHref(normalizeVideoSearch(value))));}}>
  <label className="ca-video-search-field"><Icon name="search" size={19}/><input name="q" aria-label="Search published videos" placeholder="Search videos, topics or creators" maxLength={120} value={value} onChange={event=>setValue(event.target.value)}/></label>
  <button type="submit" disabled={pending}>{pending?'Searching…':'Search'}</button>
 </form>;
}

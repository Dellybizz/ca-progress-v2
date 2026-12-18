'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import type {WorkspacePage} from '@/lib/resources/workspace';
import {DEFAULT_MANAGER_QUERY} from '@/lib/resources/workspace-navigation';
import {loadWorkspacePage,workspaceRequestUrl} from '@/lib/resources/workspace-page-cache';
import {readFolderSort} from '@/lib/resources/folder-sort-preferences';
import {FileKindIcon} from './file-thumbnail';
type Props={scope:string;preferenceKey:string;folder:string;filesOnly:boolean;refresh:number;online:boolean;busy:boolean;onNavigate:(id:string)=>void;onSwap:()=>void;onClose:()=>void;onPaste?:()=>void;targetProps:(id:string)=>{'data-folder-target':string;'data-drop-state'?:string}};
export function DestinationPane({scope,preferenceKey,folder,filesOnly,refresh,online,busy,onNavigate,onSwap,onClose,onPaste,targetProps}:Props){
 const [result,setResult]=useState<{page:WorkspacePage;refresh:number;cursor:string}|null>(null);
 const [failure,setFailure]=useState('');
 const [cursor,setCursor]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!online)return;
  let active=true;
  const query={...DEFAULT_MANAGER_QUERY,...readFolderSort(preferenceKey,folder)};
  const url=workspaceRequestUrl('my','folder',folder,query,cursor,filesOnly);
  void loadWorkspacePage(scope,url,refresh>0||attempt>0).then(page=>{
   if(active){setResult({page,refresh,cursor});setFailure('');}
  }).catch(cause=>{if(active){setResult(null);setFailure(cause instanceof Error?cause.message:'Could not open destination.');}});
  return()=>{active=false;};
 },[scope,preferenceKey,folder,filesOnly,cursor,refresh,online,attempt]);
 const page=result?.refresh===refresh&&result.cursor===cursor?result.page:null;
 const valid=Boolean(page&&(!folder||page.path.at(-1)?.id===folder));
 const children=page?.folders.filter(item=>item.parent_id===(folder||null))??[];
 return <aside className="fm-destination-pane" aria-label="Destination folder" aria-busy={online&&!page&&!failure}>
  <header className="fm-destination-header"><strong>Destination</strong><button type="button" onClick={onSwap} disabled={busy||!valid||!online} title="Swap source and destination">Swap</button><button type="button" aria-label="Close split view" onClick={onClose}>×</button></header>
  <div className="fm-destination-location">
   <button type="button" onClick={()=>onNavigate('')} disabled={!folder||busy}>My files</button>
   {folder&&valid?<><span aria-hidden="true"> / </span><strong>{page?.path.at(-1)?.name}</strong></>:null}
   {folder&&valid?<button type="button" aria-label="Up to destination parent" disabled={busy} onClick={()=>onNavigate(page?.path.at(-2)?.id??'')}>↑</button>:null}
  </div>
  {!online?<p role="status">Connect to browse the destination.</p>:failure?<p role="alert">{failure} <button type="button" onClick={()=>{setFailure('');setCursor('');setAttempt(value=>value+1);}}>Retry</button></p>:!page?<p role="status">Loading destination…</p>:!valid?<p role="alert">Folder unavailable. Choose My files.</p>:<>
   <div className="fm-destination-drop" {...targetProps(folder||'root')}>Drop selected items here to move them</div>{onPaste?<button type="button" disabled={busy||!valid||!online} onClick={onPaste}>Paste here</button>:null}
   <div className="fm-destination-list">
    {children.map(item=><button key={item.id} type="button" className="fm-destination-row" disabled={busy} {...targetProps(item.id)} onClick={()=>onNavigate(item.id)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg><span>{item.name}</span><span aria-hidden="true">›</span></button>)}
    {page.files.map(file=><Link key={file.key} className="fm-destination-row" href={file.kind==='note'?file.href:'/resources/'+encodeURIComponent(file.id)+'/view'}><FileKindIcon kind={file.kind} size={18}/><span>{file.name}</span></Link>)}
    {!children.length&&!page.files.length?<p>This folder is empty.</p>:null}
   </div>
   <footer className="fm-destination-footer"><span>{page.total} files</span>{cursor?<button type="button" onClick={()=>setCursor('')}>First page</button>:null}{page.nextCursor?<button type="button" onClick={()=>setCursor(page.nextCursor!)}>Next page</button>:null}</footer>
  </>}
 </aside>;
}

'use client';
import {useEffect,useRef,useState} from 'react';
import Image from 'next/image';
import {Icon,type IconName} from '@/components/ui/icon';
import {repairImageThumbnail} from '@/lib/resources/thumbnail-repair';
import {useStudentContext} from '@/components/academic/student-context-provider';
import {cachedPreview,loadPreview,previewMemoryKey} from '@/lib/resources/preview-memory';
import type {ManagedFile} from '@/lib/resources/file-manager';
const kindIcons: Record<ManagedFile['kind'],IconName> = {
 note:'file-note', pdf:'file-pdf', image:'image', video:'video-file', document:'file-document', link:'link', other:'file-generic'
};
export function FileKindIcon({kind,size,extension}:{kind:ManagedFile['kind'];size:number;extension?:string}) {
 const sheet=(kind==='other'||kind==='document')&&['xls','xlsx','xlsm','csv','ods'].includes((extension??'').replace(/^\./,'').toLowerCase());
 return <Icon name={sheet?'file-spreadsheet':kindIcons[kind]} size={size}/>;
}
export function FileThumbnail({file,small=false,iconOnly=false}:{file:ManagedFile;small?:boolean;iconOnly?:boolean}) {
 return <Thumbnail key={`${file.key}:${file.previewRevision??file.modified}:${file.processingState??""}`} file={file} small={small} iconOnly={iconOnly}/>;
}
function Thumbnail({file,small=false,iconOnly=false}:{file:ManagedFile;small?:boolean;iconOnly?:boolean}) {
 const student=useStudentContext(true);const box=useRef<HTMLDivElement>(null);
 const preview=!iconOnly&&file.previewUrl?file.previewUrl+(file.previewUrl.includes('?')?'&':'?')+'v='+encodeURIComponent((file.previewRevision??file.modified)+':'+(file.processingState??'')):'';
 const memoryKey=previewMemoryKey(JSON.stringify([student?.userId,student?.contextKey]),preview);
 const staticPreview=preview.startsWith('/resources-preview/');
 const [source,setSource]=useState<string|undefined>(()=>staticPreview?preview:cachedPreview(memoryKey));
 const [failed,setFailed]=useState(false),[loaded,setLoaded]=useState(Boolean(source)),[retry,setRetry]=useState(0);const repaired=useRef(false);
 const blocked=['failed','quarantined','unsupported'].includes(file.processingState??'');
 useEffect(()=>{if(!failed||blocked||retry>=3)return;const timer=setTimeout(()=>{setRetry(value=>value+1);setFailed(false);},5000);return()=>clearTimeout(timer);},[failed,retry,blocked]);
 useEffect(()=>{const node=box.current;if(!node||!preview||blocked||staticPreview)return;let cancelled=false;
  const load=()=>{void loadPreview(memoryKey,preview+(retry?'&attempt='+retry:'')).then(value=>{if(!cancelled){setSource(value);setFailed(false);}}).catch(()=>{if(!cancelled)setFailed(true);});};
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load();}},{rootMargin:'240px'});observer.observe(node);return()=>{cancelled=true;observer.disconnect();};
 },[preview,memoryKey,blocked,retry,staticPreview]);
 const visual=!iconOnly&&file.kind!=='note'&&source&&!failed&&!blocked;
 const message=loaded?'':file.processingState==='quarantined'?'File needs review':file.processingState==='failed'?'Preview needs retry':file.processingState==='unsupported'?'No preview available':retry>=3?'Preview not ready':['queued','processing'].includes(file.processingState??'')?'Preparing preview…':failed?'Preview unavailable':'';
 return <div ref={box} className={`fm-thumbnail fm-thumbnail--${file.kind}${small?' fm-thumbnail--small':''}${loaded?' has-preview':''}`}>
  {visual?<Image src={source!} alt="" fill unoptimized sizes={small?'42px':'768px'} loading="eager" decoding="async" onLoad={event=>{setLoaded(true);if(file.kind==='image'&&file.canManage&&file.thumbnailMissing!==false&&!repaired.current){repaired.current=true;const image=event.currentTarget;repairImageThumbnail(image,file.previewUrl!,()=>{void loadPreview(memoryKey,preview+'&quality=high',true).then(value=>{if(image.isConnected)setSource(value);}).catch(()=>undefined);},memoryKey);}}} onError={()=>{setLoaded(false);setFailed(true);}}/>:file.kind==='note'&&!small?<div className="fm-note-paper"><FileKindIcon kind="note" size={18}/><p>{file.excerpt||'Open to read this note.'}</p></div>:<><div className="fm-file-glyph"><FileKindIcon kind={file.kind} extension={file.extension} size={small?19:36}/><b>{file.extension}</b></div></>}
  {message&&!small?<span className="fm-preview-unavailable">{message}</span>:null}
 </div>;
}

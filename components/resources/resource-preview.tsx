"use client";
import {useEffect,useState,type MouseEvent} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {resourceReturn} from '@/lib/resources/preview-navigation';
import {useStudentContext} from '@/components/academic/student-context-provider';
import {getOfflineFile} from '@/lib/offline/database';
import {mediaKind} from '@/lib/resources/media-kind';
import {MediaSurface} from './media-surface';
import {PdfPreview} from './pdf-preview';
import {Icon} from '@/components/ui/icon';
export type ResourceViewerProps={id:string;title:string;filename:string;mimeType:string};
const savedFile=async(owner:string,id:string)=>(await getOfflineFile(owner,id))?.file||null;
export function ResourceViewer(props:ResourceViewerProps){return <ResourcePreview {...props}/>;}
export function ResourcePreview(props:ResourceViewerProps&{loadFile?:(owner:string,id:string)=>Promise<Blob|null>;localOnly?:boolean}){
 const context=useStudentContext();return <Preview key={JSON.stringify([context.userId,props.id,props.mimeType])} {...props} owner={context.userId||''}/>;
}
function Preview({id,title,filename,mimeType,owner,loadFile=savedFile,localOnly=false}:ResourceViewerProps&{owner:string;loadFile?:(owner:string,id:string)=>Promise<Blob|null>;localOnly?:boolean}){
 const query=useSearchParams(),router=useRouter();
 const [state,setState]=useState<{source?:string;text?:string;local?:boolean;mime?:string;revision?:string;signIn?:boolean;error?:string}>({}),[retry,setRetry]=useState(0);
 const access='/api/resources/'+encodeURIComponent(id)+'/access',kind=mediaKind(state.mime||mimeType);
 useEffect(()=>{let active=true,url='';const controller=new AbortController();
  void(async()=>{
   const file=owner&&(localOnly||!navigator.onLine)?await loadFile(owner,id):null;if(!active)return;
   if(file){url=URL.createObjectURL(file);let text='';if(mediaKind(file.type||mimeType)==='other'){try{const response=await fetch('/api/resources/'+encodeURIComponent(id)+'/preview?text=1',{signal:controller.signal});if(response.ok)text=(await response.json()).text||'';}catch{/* Original remains available even without extracted text. */}}if(active)setState({source:url,local:true,mime:file.type||mimeType,text,revision:(file as Blob & {previewRevision?:string}).previewRevision});return;}
   if(localOnly)throw Error('This file is not saved on this device. Download it before opening offline.');
   const response=await fetch('/api/resources/'+encodeURIComponent(id)+'/preview?text=1',{signal:controller.signal,cache:'no-store'});
   if(response.status===401){if(active)setState({signIn:true,error:'Sign in again to open this file.'});return;}
   const info=await response.json().catch(()=>({}));if(!response.ok)throw Error(info.error||'This preview is unavailable.');
   if(['quarantined','failed'].includes(info.state))throw Error(info.message||'This file did not pass inspection.');
   if(info.state==='unavailable')throw Error('A verified preview is unavailable. Try Download original, or upload the original again if you own it.');
   if(['queued','processing'].includes(info.state))throw Error('The file check has not finished. Try again later. If this persists, upload the original again if you own it.');
   if(info.downloadOnly)throw Error(info.message||'This file currently supports download only.');
   if(active)setState({source:access+'?preview=1'+(info.revision?'&revision='+encodeURIComponent(info.revision):''),revision:info.revision,text:info.text||'',mime:info.mimeType||mimeType});
  })().catch(cause=>{if(active)setState({error:cause instanceof Error?cause.message:'Preview could not load.'});});
  return()=>{active=false;controller.abort();if(url)URL.revokeObjectURL(url);};
 },[owner,id,access,loadFile,localOnly,mimeType,retry]);
 const returnHref=resourceReturn(query.get('from'));
 const revisionQuery=state.revision?'&revision='+encodeURIComponent(state.revision):'';
 function goBack(event:MouseEvent<HTMLAnchorElement>){
  try {
   const entry=query.get('entry');
   if(entry&&sessionStorage.getItem('ca-resource-return')===entry&&window.history.length>1){
    event.preventDefault();sessionStorage.removeItem('ca-resource-return');router.back();
   }
  } catch { /* Use the explicit return link. */ }
 }
 const external=state.source?<a href={state.local&&!localOnly?state.source:access+'?external=1'+revisionQuery} target="_blank" rel="noopener noreferrer">Open in external viewer</a>:null;
 const download=<a href={state.local&&!localOnly?state.source:access+'?download=1'+revisionQuery} download={state.local&&!localOnly?filename:undefined}>Download original</a>;
 const close=<Link href={returnHref} onClick={goBack} aria-label={kind==='pdf'?'Close PDF':'Close preview'} title="Close preview"  className="pdf-preview-close"><Icon name="close" size={18}/></Link>;
 const pdf=kind==='pdf';
 const searchKey=owner&&state.revision?JSON.stringify([owner,id,state.revision,!!state.local]):undefined;
 if(pdf&&state.source&&!state.error)return <section className="mobile-resource-viewer mobile-resource-viewer--fullscreen ca-pdf-fullscreen" aria-label={`Viewing ${title}`}>
  <PdfPreview source={state.source} title={title} filename={filename} close={close} searchKey={searchKey} actions={<>{external}{download}</>}/>
 </section>;
 return <section className="mobile-resource-viewer mobile-resource-viewer--fullscreen ca-other-fullscreen" aria-label={`Viewing ${title}`}>
 <header className="ca-pdf-reader ca-media-header"><div className="ca-pdf-toolbar">
  <div className="ca-pdf-toolbar-file"><strong title={filename}>{filename}</strong></div>
  <div className="ca-pdf-toolbar-controls"><span>{kind==='other'&&state.text?'Text preview':state.local?'Saved copy':''}</span></div>
  <div className="ca-pdf-toolbar-actions"><details><summary aria-label="More options" title="More options"><Icon name="more" size={18}/></summary><div className="ca-pdf-more">{external}{download}</div></details>{close}</div>
 </div></header>
 <div className="ca-media-content">
 {state.error?<div role="alert"><p>{state.error}</p>{state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}<button type="button" onClick={()=>{setState({});setRetry(value=>value+1);}}>Retry preview</button></div>:!state.source?<p role="status">Opening preview…</p>:kind!=='other'?<MediaSurface source={state.source} title={title} mimeType={state.mime||mimeType}/>:state.text?<article className="fm-document-preview"><p style={{whiteSpace:'pre-wrap'}}>{state.text}</p></article>:<p>Preview is not available for this file type. Download the original to open it in another app.</p>}
 </div></section>;
}

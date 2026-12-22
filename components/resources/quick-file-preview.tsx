'use client';
import {lazy,Suspense,useEffect,useState} from 'react';
import type {ManagedFile} from '@/lib/resources/file-manager';
import {mediaKind} from '@/lib/resources/media-kind';
import {quickPreviewData,type QuickPreviewData} from '@/lib/resources/quick-preview';
import {resourceViewHref} from '@/lib/resources/preview-navigation';
import {FileThumbnail} from './file-thumbnail';
import {PdfPreview} from './pdf-preview';
const MediaSurface=lazy(()=>import('./media-surface').then(module=>({default:module.MediaSurface})));
export function QuickFilePreview({file,onOpen,onDetails}:{file:ManagedFile;onOpen:()=>void;onDetails:()=>void}){
 return <Preview key={file.key+':'+(file.previewRevision??file.modified)} file={file} onOpen={onOpen} onDetails={onDetails}/>;
}
function Preview({file,onOpen,onDetails}:{file:ManagedFile;onOpen:()=>void;onDetails:()=>void}){
 const upload=file.key.startsWith('upload:')&&!file.trashedAt;
 const [data,setData]=useState<QuickPreviewData|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!upload)return;
  const controller=new AbortController();let active=true;
  const root='/api/resources/'+encodeURIComponent(file.id);
  void fetch(root+'/preview?text=1',{signal:controller.signal,cache:'no-store'}).then(async response=>{
   const info=await response.json();
   if(!response.ok)throw Error(info.error||'Preview unavailable.');
   if(active)setData(quickPreviewData(file.id,info));
  }).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Preview could not load.');});
  return()=>{active=false;controller.abort();};
 },[upload,file.id,retry]);
 const pdf=upload&&(data?mediaKind(data.mime)==='pdf':file.kind==='pdf');
 const retryPreview=()=>{setData(null);setError('');setRetry(value=>value+1);};
 return <div className="fm-quick-preview">
  <h3>{file.name}</h3><div className="fm-quick-preview-actions"><button type="button" onClick={onOpen}>Open full file</button><button type="button" onClick={onDetails}>File details</button></div>
  {file.kind==='note'?<><FileThumbnail file={file}/><p className="fm-quick-preview-caption">Note excerpt · open the full note to read or edit.</p></>:!upload?<><FileThumbnail file={file}/><p>{file.excerpt||'Open the original to view this file.'}</p></>:pdf?<div className="fm-quick-preview-media"><PdfPreview source={data?.source??''} canManage={data?.canManage===true} title={file.name} filename={file.filename} sourceError={error||undefined} onSourceRetry={retryPreview}/></div>:error?<div role="alert"><p>{error}</p><button type="button" onClick={()=>{setData(null);setError('');setRetry(value=>value+1);}}>Retry preview</button></div>:!data?<p role="status">Loading preview…</p>:mediaKind(data.mime)!=='other'?<div className="fm-quick-preview-media"><Suspense fallback={<p role="status">Opening viewer…</p>}><MediaSurface source={data.source} adaptiveSource={data.adaptiveSource} adaptiveHeights={data.adaptiveHeights} poster={data.poster} restoreHref={typeof window!=='undefined'?resourceViewHref(file.id,file.name):undefined} canManage={data.canManage} mimeType={data.mime} title={file.name}/></Suspense></div>:data.text?<div className="fm-quick-preview-text">{data.text}</div>:<><FileThumbnail file={file}/><p>This format has no readable quick preview. Open the original instead.</p></>}
 </div>;
}

"use client";
import {useViewerTiming} from '@/components/viewers/use-viewer-timing';
import {useEffect,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {ViewerCloseLink} from './viewer-close-link';
import {useStudentContext} from '@/components/academic/student-context-provider';
import {getOfflineFile} from '@/lib/offline/database';
import {revokePreviewSource} from '@/lib/resources/video-presentation';
import {fileHlsPlayback,type FileHlsPlayback} from '@/lib/resources/file-hls-client';
import {wordPreviewFormat,isSpreadsheetMime,mediaKind} from '@/lib/resources/media-kind';
import {photoPreviewCache} from '@/lib/resources/photo-preview-cache';
import {requestPreviewMetadata} from '@/lib/resources/preview-metadata-request';
import {canPrefetchViewer} from '@/lib/resources/viewer-prefetch-policy';
import {selectWordPreviewAccount} from '@/lib/resources/word-preview-cache';
import {FullscreenPdfPreview,PdfPreview} from './pdf-preview';
import {UniversalPhotoViewer} from '@/components/viewers/universal-photo-viewer';
import {FullscreenVideoPreview,UniversalVideoViewer} from '@/components/viewers/universal-video-viewer';
import {UniversalSpreadsheetViewer} from '@/components/viewers/universal-spreadsheet-viewer';
import {UniversalDocumentViewer} from '@/components/viewers/universal-document-viewer';
import {ViewerIcon} from '@/components/viewers/viewer-icon';
export type ResourceViewerProps={id:string;title:string;filename:string;mimeType:string;canManage?:boolean;photoOverlay?:boolean;onClosePhoto?:()=>void;pdfOverlay?:boolean;pdfClose?:ReactNode;compact?:boolean;restoreHref?:string};
const savedFile=async(owner:string,id:string)=>(await getOfflineFile(owner,id))?.file||null;
export function ResourceViewer(props:ResourceViewerProps){return <ResourcePreview {...props}/>;}
export function ResourcePreview(props:ResourceViewerProps&{loadFile?:(owner:string,id:string)=>Promise<Blob|null>;localOnly?:boolean}){
 const context=useStudentContext();return <Preview key={JSON.stringify([context.userId,props.id,props.mimeType])} {...props} owner={context.userId||''}/>;
}
function Preview({id,title,filename,mimeType,owner,canManage=false,loadFile=savedFile,localOnly=false,photoOverlay=false,onClosePhoto,pdfOverlay=false,pdfClose,compact=false,restoreHref}:ResourceViewerProps&{owner:string;loadFile?:(owner:string,id:string)=>Promise<Blob|null>;localOnly?:boolean}){
 const [state,setState]=useState<FileHlsPlayback&{source?:string;thumbnail?:string;canManage?:boolean;text?:string;local?:boolean;mime?:string;revision?:string;signIn?:boolean;error?:string}>({}),[retry,setRetry]=useState(0);
 useViewerTiming('resource',retry,{authorization:state.canManage!==undefined&&!state.local,source:Boolean(state.source),error:Boolean(state.error)});
 const access='/api/resources/'+encodeURIComponent(id)+'/access',kind=mediaKind(state.mime||mimeType);
 useEffect(()=>{let active=true,url='',thumbnailUrl='',thumbnailRequest:AbortController|undefined;const controller=new AbortController();photoPreviewCache.selectAccount(owner);
  void(async()=>{
   const file=owner&&(localOnly||!navigator.onLine)?await loadFile(owner,id):null;if(!active)return;
   if(file){url=URL.createObjectURL(file);let text='';if(mediaKind(file.type||mimeType)==='other'&&!isSpreadsheetMime(file.type||mimeType)){try{const response=await fetch('/api/resources/'+encodeURIComponent(id)+'/preview?text=1',{signal:controller.signal});if(response.ok)text=(await response.json()).text||'';}catch{/* Original remains available even without extracted text. */}}if(active)setState({source:url,canManage:canManage===true,local:true,mime:file.type||mimeType,text,revision:(file as Blob & {previewRevision?:string}).previewRevision});return;}
   if(localOnly)throw Error('This file is not saved on this device. Download it before opening offline.');
   const {ok,status,info}=await requestPreviewMetadata(owner,id,controller.signal);
   if(!active)return;
   if(status===401){photoPreviewCache.clear();selectWordPreviewAccount('');setState({signIn:true,error:'Sign in again to open this file.'});return;}
   if(!ok)throw Error(info.error||'This preview is unavailable.');
   if(active)setState(previous=>({...previous,canManage:info.canManage===true}));
   if(info.state==='quarantined'||info.state==='failed')throw Error(info.message||'This file did not pass inspection.');
   if(info.state==='unavailable')throw Error('A verified preview is unavailable. If you own the file, download or upload the original again.');
   if(info.state==='queued'||info.state==='processing')throw Error('The file check has not finished. Try again later. If this persists, upload the original again if you own it.');
   if(info.downloadOnly)throw Error(info.message||'This file currently supports download only.');
   // Each open still obtains fresh authorization, inspection and the current R2 revision.
   // Only verified image bytes are retained in the current account's browser memory.
   if(!active)return;
   const verifiedMime=info.mimeType||mimeType;
   let source=access+'?preview=1'+(info.revision?'&revision='+encodeURIComponent(info.revision):'');
   if(owner&&info.state==='ready'&&mediaKind(verifiedMime)==='image'&&typeof info.revision==='string'&&/^[0-9a-f]{64}$/.test(info.revision)){
    if(retry>0)photoPreviewCache.invalidate(owner,id);
    let blob=photoPreviewCache.get(owner,id,info.revision);
    if(!blob&&info.hasThumbnail&&Number(info.sourceBytes)>=1024*1024&&canPrefetchViewer()){
      const previewController=new AbortController();
      thumbnailRequest=previewController;
      const thumbnail='/api/resources/'+encodeURIComponent(id)+'/preview?thumbnailOnly=1&revision='+encodeURIComponent(info.revision);
      void fetch(thumbnail,{signal:previewController.signal,cache:'no-store'}).then(response=>response.ok?response.blob():null).then(image=>{
       if(!active||previewController.signal.aborted||!image?.size||!image.type.startsWith('image/'))return;
       thumbnailUrl=URL.createObjectURL(image);
       setState(previous=>({...previous,thumbnail:thumbnailUrl}));
      }).catch(()=>{});
    }
    if(!blob){
     const imageResponse=await fetch(source,{signal:controller.signal,cache:'no-store'});
     if(!imageResponse.ok)throw Error('Unable to load this photo. Retry the preview.');
     blob=await imageResponse.blob();
     if(!active)return;
     if(!blob.type.startsWith('image/')||!blob.size)throw Error('The verified photo could not be displayed.');
     photoPreviewCache.put(owner,id,info.revision,blob);
    }
    if(!active)return;
    thumbnailRequest?.abort();
    url=URL.createObjectURL(blob);source=url;
   }
   if(active)setState(previous=>({...fileHlsPlayback(id,info),thumbnail:previous.thumbnail,canManage:info.canManage===true,source,revision:info.revision,text:info.text||'',mime:verifiedMime}));
  })().catch(cause=>{thumbnailRequest?.abort();if(active){photoPreviewCache.invalidate(owner,id);setState(previous=>({...previous,error:cause instanceof Error?cause.message:'Preview could not load.'}));}});
  return()=>{active=false;controller.abort();thumbnailRequest?.abort();if(url)revokePreviewSource(url);if(thumbnailUrl)URL.revokeObjectURL(thumbnailUrl);};
 },[owner,id,access,loadFile,localOnly,mimeType,retry,canManage]);
 const revisionQuery=state.revision?'&revision='+encodeURIComponent(state.revision):'';
 const external=state.canManage&&state.source?<a href={state.local&&!localOnly?state.source:access+'?external=1'+revisionQuery} target="_blank" rel="noopener noreferrer" aria-label="Open in external viewer" title="Open in external viewer"><ViewerIcon name="external" size={20}/></a>:null;
 const download=state.canManage?<a href={state.local&&!localOnly?state.source:access+'?download=1'+revisionQuery} download={state.local&&!localOnly?filename:undefined} aria-label="Download original" title="Download original"><ViewerIcon name="download" size={20}/><span>Download original</span></a>:null;
 // Select the PDF surface before metadata arrives. The filename only hints at
 // the pending UI; verified MIME and permission still control the actual file.
 const pdf=kind==='pdf'||(!state.source&&!state.mime&&/\.pdf$/i.test(filename));
 const video=kind==='video'||(!state.source&&!state.mime&&/\.(mp4|webm)$/i.test(filename));
 const photo=kind==='image'||(!state.source&&!state.mime&&/\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i.test(filename));
 const spreadsheet=isSpreadsheetMime(state.mime||mimeType)||(!state.source&&!state.mime&&/\.(xlsx|xls|csv|ods)$/i.test(filename));
 const close=compact?undefined:<ViewerCloseLink fallback="/my-study-files" label={pdf?'Close PDF':video?'Close video':'Close preview'}/>;
 const retryPreview=()=>{setState({});setRetry(value=>value+1);};
 const searchKey=owner&&state.revision?JSON.stringify([owner,id,state.revision,!!state.local]):undefined;
 const pdfMismatch=pdfOverlay&&Boolean(state.mime)&&kind!=='pdf';
 if(pdfOverlay)return <PdfPreview source={state.error||pdfMismatch?'':state.source??''} canManage={state.canManage===true} title={title} filename={filename} close={pdfClose} searchKey={searchKey} sourceError={state.error||(pdfMismatch?'This file is not a supported PDF.':undefined)} onSourceRetry={retryPreview} sourceRecovery={<>{state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}{download}</>}/>;
 const photoMismatch=photoOverlay&&Boolean(state.mime)&&kind!=='image';
 if(photoOverlay||photo)return <UniversalPhotoViewer compact={compact} source={state.error||photoMismatch?'':state.source??''} title={title} filename={filename}
  thumbnail={state.thumbnail} previewKey={id+':'+retry}
  close={photoOverlay?<button type="button" aria-label="Close photo preview" title="Close photo preview" onClick={onClosePhoto}><ViewerIcon name="x" size={18}/></button>:close}
  ownerActions={download} sourceError={state.error||(photoMismatch?'This file is not a supported photo.':undefined)} onRetry={retryPreview}
  recovery={state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}/>;
 if(pdf&&compact)return <PdfPreview source={state.error?'':state.source??''} canManage={state.canManage===true} title={title} filename={filename} searchKey={searchKey} sourceError={state.error} onSourceRetry={retryPreview} sourceRecovery={<>{state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}{download}</>}/>;
 if(pdf)return <FullscreenPdfPreview source={state.error?'':state.source??''} canManage={state.canManage===true} title={title} filename={filename} close={close} searchKey={searchKey} sourceError={state.error} onSourceRetry={retryPreview} sourceRecovery={<>{state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}{download}</>}/>;
 if(video&&compact)return <UniversalVideoViewer mode="file" adaptiveSource={state.adaptiveSource} adaptiveHeights={state.adaptiveHeights} poster={state.poster} source={state.error?'':state.source??''} canManage={state.canManage===true} title={title} filename={filename} ownerActions={download} sourceError={state.error} onSourceRetry={retryPreview} restoreHref={restoreHref} resourceKey={JSON.stringify([id,state.revision||''])} sourceRecovery={state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}/>;
 if(video)return <FullscreenVideoPreview adaptiveSource={state.adaptiveSource} adaptiveHeights={state.adaptiveHeights} poster={state.poster} resourceKey={JSON.stringify([id,state.revision||''])} source={state.error?'':state.source??''} canManage={state.canManage===true} title={title} filename={filename} close={close} ownerActions={download} sourceError={state.error} onSourceRetry={retryPreview} sourceRecovery={state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}/>;

 if(spreadsheet)return <UniversalSpreadsheetViewer mimeType={state.mime||mimeType} key={state.source||'pending'} source={state.error?'':state.source??''} title={title} filename={filename} canManage={state.canManage===true} ownerActions={download} compact={compact} close={close} sourceError={state.error} onRetry={retryPreview} recovery={state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null}/>;
 const wordFormat=wordPreviewFormat(state.mime||mimeType);
 const pagePreview=wordFormat&&(!state.source||state.canManage===true&&(state.local||state.revision))?{source:state.source,format:wordFormat,owner}:undefined;
 return <UniversalDocumentViewer pagePreview={pagePreview} title={title} filename={filename} text={state.text} loaded={Boolean(state.source)} sourceError={state.error} onRetry={retryPreview} recovery={state.signIn?<Link href={'/login?next='+encodeURIComponent('/resources/'+id+'/view')}>Sign in</Link>:null} ownerActions={<>{external}{download}</>} close={close} compact={compact}/>;
}

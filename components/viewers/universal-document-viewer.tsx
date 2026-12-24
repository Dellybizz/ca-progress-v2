'use client';

import type {WordPreviewFormat} from '@/lib/resources/media-kind';
import {useRef,useState,type ReactNode} from 'react';
import {ViewerHeader,ViewerSidebar,ViewerZoomControls,ViewerState} from './viewer-chrome';
import {ViewerFullscreenButton} from './viewer-fullscreen-button';
import {WordPagePreview} from './word-page-preview';
import {useViewerFullscreen} from './use-viewer-fullscreen';

type Props={pagePreview?:{source?:string;owner?:string;format:WordPreviewFormat};title:string;filename?:string;text?:string;loaded:boolean;sourceError?:string;onRetry?:()=>void;recovery?:ReactNode;ownerActions?:ReactNode;close?:ReactNode;compact?:boolean};
/** Verified Word pages with extracted text fallback. */
export function UniversalDocumentViewer({pagePreview,...props}:Props){
 return pagePreview&&!props.sourceError?<WordPagePreview key={props.filename||props.title} {...pagePreview} {...props}/>:<TextDocumentPreview {...props}/>;
}
function TextDocumentPreview({title,filename,text,loaded,sourceError,onRetry,recovery,ownerActions,close,compact}:Props){
 const host=useRef<HTMLElement>(null);
 const {fullscreen,expanded,toggleFullscreen}=useViewerFullscreen(host);
 const [percent,setPercent]=useState(100);
 const ready=loaded&&!sourceError,hasText=ready&&Boolean(text);
 const zoom=(value:number)=>setPercent(Math.max(50,Math.min(300,Math.round(value))));
 return <section ref={host} className={'ca-viewer-shell ca-universal-document'+(compact?' ca-universal-document--compact':'')} data-viewer-expanded={expanded} aria-label={'Document preview: '+title}>
  <ViewerHeader title={filename||title} detail={hasText?'Text preview':undefined} close={close} actions={<>{ownerActions}<ViewerFullscreenButton active={fullscreen||expanded} disabled={!ready} onToggle={toggleFullscreen}/></>}/>
  <div className="ca-viewer-body">
   <ViewerSidebar label="Document tools"><ViewerZoomControls percent={percent} disabled={!hasText} canZoomIn={percent<300} canZoomOut={percent>50} onZoom={zoom} onZoomIn={()=>zoom(percent+25)} onZoomOut={()=>zoom(percent-25)} onFit={()=>zoom(100)} label="Text zoom" fitLabel="Reset text zoom"/></ViewerSidebar>
   <div className="ca-document-stage">
    {hasText?<article className="ca-document-page" style={{fontSize:16*percent/100}}>{text}</article>:<ViewerState loadingLabel="Loading document" error={sourceError} retry={onRetry} recovery={recovery}>{ready?'Preview is not available for this file type.':undefined}</ViewerState>}
   </div>
  </div>
 </section>;
}

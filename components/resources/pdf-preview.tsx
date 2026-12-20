'use client';
import {UniversalPdfViewer,type UniversalPdfProps} from '@/components/viewers/universal-pdf-viewer';

// All PDF surfaces use one viewer, including offline blob sources.
export function FullscreenPdfPreview(props:UniversalPdfProps){
 return <section className="mobile-resource-viewer mobile-resource-viewer--fullscreen ca-pdf-fullscreen" aria-label={`Viewing ${props.title}`}>
  <PdfPreview {...props}/>
 </section>;
}
export function PdfPreview(props:UniversalPdfProps){
 return <UniversalPdfViewer key={JSON.stringify([props.source,props.searchKey,props.canManage===true])} {...props}/>;
}

'use client';
import {lazy,Suspense} from 'react';
import type {ManagedFile} from '@/lib/resources/file-manager';
import {PdfPreviewDialog} from './pdf-preview-dialog';
import {PdfLoadingStage} from '@/components/viewers/pdf-loading-stage';

const ResourcePreview=lazy(()=>import('./resource-preview').then(module=>({default:module.ResourcePreview})));

export function PdfFileDialog({file,onClose}:{file:ManagedFile;onClose:()=>void}){
 return <PdfPreviewDialog title={file.name} onClose={onClose}>{({close})=><Suspense fallback={<section className="ca-universal-pdf" aria-label={`PDF viewer: ${file.name}`}><header className="ca-universal-pdf-header"><strong>{file.filename}</strong><div className="ca-universal-pdf-actions">{close}</div></header><div className="ca-pdf-stage-frame"><PdfLoadingStage/></div></section>}>
  <ResourcePreview id={file.id} title={file.name} filename={file.filename} mimeType="application/pdf" canManage={file.canManage} pdfOverlay pdfClose={close}/>
 </Suspense>}</PdfPreviewDialog>;
}

'use client';
import {lazy,Suspense} from 'react';
import type {ManagedFile} from '@/lib/resources/file-manager';
import {PdfPreviewDialog} from './pdf-preview-dialog';
import {PdfPreview} from './pdf-preview';

const ResourcePreview=lazy(()=>import('./resource-preview').then(module=>({default:module.ResourcePreview})));

export function PdfFileDialog({file,onClose}:{file:ManagedFile;onClose:()=>void}){
 return <PdfPreviewDialog title={file.name} onClose={onClose}>{({close})=><Suspense fallback={<PdfPreview source="" title={file.name} filename={file.filename} close={close}/>}>
  <ResourcePreview id={file.id} title={file.name} filename={file.filename} mimeType="application/pdf" canManage={file.canManage} pdfOverlay pdfClose={close}/>
 </Suspense>}</PdfPreviewDialog>;
}

'use client';
import type {ManagedFile} from '@/lib/resources/file-manager';
import {resourceViewHref} from '@/lib/resources/preview-navigation';
import {FileThumbnail} from './file-thumbnail';
import {ResourcePreview} from './resource-preview';

export function QuickFilePreview({file,onOpen,onDetails}:{file:ManagedFile;onOpen:()=>void;onDetails:()=>void}){
 const upload=file.key.startsWith('upload:')&&!file.trashedAt;
 return <div className="fm-quick-preview">
  <h3>{file.name}</h3><div className="fm-quick-preview-actions"><button type="button" onClick={onOpen}>Open full file</button><button type="button" onClick={onDetails}>File details</button></div>
  {file.kind==='note'?<><FileThumbnail file={file}/><p className="fm-quick-preview-caption">Note excerpt · open the full note to read or edit.</p></>:!upload?<><FileThumbnail file={file}/><p>{file.excerpt||'Open the original to view this file.'}</p></>:<div className="fm-quick-preview-media"><ResourcePreview key={file.key+':'+(file.previewRevision??file.modified)} id={file.id} title={file.name} filename={file.filename} mimeType="application/octet-stream" canManage={file.canManage} compact restoreHref={typeof window!=='undefined'?resourceViewHref(file.id,file.name):'/resources/'+encodeURIComponent(file.id)+'/view'}/></div>}
 </div>;
}

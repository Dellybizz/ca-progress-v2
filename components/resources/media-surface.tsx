'use client';

import {mediaKind} from '@/lib/resources/media-kind';
import {PdfPreview} from './pdf-preview';
import {UniversalPhotoViewer} from '@/components/viewers/universal-photo-viewer';
import {UniversalVideoViewer} from '@/components/viewers/universal-video-viewer';

export function MediaSurface({source,mimeType,title,canManage=false,restoreHref}:{source:string;mimeType:string;title:string;canManage?:boolean;restoreHref?:string}){
 const kind=mediaKind(mimeType);
 if(kind==='image')return <UniversalPhotoViewer source={source} title={title}/>;
 if(kind==='pdf')return <PdfPreview source={source} canManage={canManage} title={title}/>;
 if(kind==='video')return <UniversalVideoViewer mode="file" source={source} canManage={canManage} title={title} restoreHref={restoreHref}/>;
 return null;
}

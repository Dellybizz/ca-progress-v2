'use client';

import type {FileHlsPlayback} from '@/lib/resources/file-hls-client';
import {isSpreadsheetMime,mediaKind} from '@/lib/resources/media-kind';
import {PdfPreview} from './pdf-preview';
import {UniversalPhotoViewer} from '@/components/viewers/universal-photo-viewer';
import {UniversalVideoViewer} from '@/components/viewers/universal-video-viewer';
import {UniversalSpreadsheetViewer} from '@/components/viewers/universal-spreadsheet-viewer';
import {UniversalDocumentViewer} from '@/components/viewers/universal-document-viewer';

export function MediaSurface({source,mimeType,title,canManage=false,restoreHref,adaptiveSource,adaptiveHeights,poster}:FileHlsPlayback&{source:string;mimeType:string;title:string;canManage?:boolean;restoreHref?:string}){
 const kind=mediaKind(mimeType);
 if(kind==='image')return <UniversalPhotoViewer source={source} title={title} compact/>;
 if(kind==='pdf')return <PdfPreview source={source} canManage={canManage} title={title}/>;
 if(kind==='video')return <UniversalVideoViewer mode="file" adaptiveSource={adaptiveSource} adaptiveHeights={adaptiveHeights} poster={poster} source={source} canManage={canManage} title={title} restoreHref={restoreHref}/>;
 if(isSpreadsheetMime(mimeType))return <UniversalSpreadsheetViewer mimeType={mimeType} source={source} title={title} canManage={canManage} compact/>;
 return <UniversalDocumentViewer title={title} loaded={Boolean(source)} compact/>;
}


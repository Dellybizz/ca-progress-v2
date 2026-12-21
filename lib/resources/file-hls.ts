import 'server-only';
import type {authorizedPreview} from './preview-access';
import {RESOURCE_R2_STORAGE_BUCKET} from './r2';
import {getVideoHls,validHlsIdentity} from './video-hls';

// Use the effective inspected source (including the owner's active private version).
// Never use publication status as an alternative to My Files authorization.
export async function getFileVideoHls(allowed:Awaited<ReturnType<typeof authorizedPreview>>){
 if(!allowed||allowed.sourceBucket!==RESOURCE_R2_STORAGE_BUCKET||!['video/mp4','video/webm'].includes(allowed.sourceMime)||allowed.inspection?.state!=='ready')return null;
 const revision=allowed.inspection.content_sha256,sourceId=allowed.sourceId;
 if(!validHlsIdentity(sourceId,revision))return null;
 const descriptor=await getVideoHls({id:sourceId,source_hash:revision});
 return descriptor?{sourceId,revision,descriptor}:null;
}

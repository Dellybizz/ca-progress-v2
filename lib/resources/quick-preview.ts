import {fileHlsPlayback,type FileHlsPlayback} from './file-hls-client';
import {mediaKind} from './media-kind';
export type QuickPreviewData=FileHlsPlayback&{source:string;mime:string;text:string;canManage:boolean};
export function quickPreviewData(id:string,info:Record<string,unknown>):QuickPreviewData{
 const state=String(info.state??'unavailable');
 if(!['ready','unsupported'].includes(state)||info.downloadOnly===true)throw Error(typeof info.message==='string'?info.message:['queued','processing'].includes(state)?'The file is still being checked.':'A verified preview is not available.');
 const mime=typeof info.mimeType==='string'?info.mimeType:'application/octet-stream';
 const revision=typeof info.revision==='string'?info.revision:'';
 return {...fileHlsPlayback(id,info),canManage:info.canManage===true,mime,text:typeof info.text==='string'?info.text:'',source:mediaKind(mime)==='other'?'':'/api/resources/'+encodeURIComponent(id)+'/access?preview=1'+(revision?'&revision='+encodeURIComponent(revision):'')};
}
export type WorkspaceStorageUsage={usedBytes:number;limitBytes:number;allowed:boolean};
export function parseStorageUsage(value:unknown):WorkspaceStorageUsage{
 if(!value||typeof value!=='object')throw Error('Storage usage unavailable.');
 const {usedBytes,limitBytes,allowed}=value as Record<string,unknown>;
 if(typeof usedBytes!=='number'||!Number.isFinite(usedBytes)||usedBytes<0||typeof limitBytes!=='number'||!Number.isFinite(limitBytes)||limitBytes<0||typeof allowed!=='boolean')throw Error('Storage usage unavailable.');
 return {usedBytes,limitBytes,allowed};
}


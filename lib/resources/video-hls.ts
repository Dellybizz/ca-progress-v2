import 'server-only';
import {getResourceR2Bucket} from './r2';
import type {PublishedVideo} from './published-videos';
export type HlsDescriptor={version:1;revision:string;generation:string;duration:number;renditions:{height:number;width:number;segments:number}[]};
export const hlsPrefix=(id:string,revision:string)=>'video-hls/'+id+'/'+revision;
export function validHlsIdentity(id:string,revision:string){return /^[a-f0-9-]{36}$/.test(id)&&/^[a-f0-9]{64}$/.test(revision);}
export function allowedHlsAsset(asset:string[],descriptor:HlsDescriptor){
 if(asset.length===1&&['master.m3u8','poster.jpg'].includes(asset[0]))return true;
 if(asset.length!==2||!/^v\d{3,4}$/.test(asset[0]))return false;
 const level=descriptor.renditions.find(r=>'v'+r.height===asset[0]);
 if(!level)return false;
 if(asset[1]==='index.m3u8')return true;
 const match=/^seg(\d{5})\.ts$/.exec(asset[1]);
 return !!match&&Number(match[1])<level.segments;
}
export async function getVideoHls(video:PublishedVideo):Promise<HlsDescriptor|null>{
 if(!validHlsIdentity(video.id,video.source_hash))return null;
 const bucket=getResourceR2Bucket();
 const object=await bucket.get(hlsPrefix(video.id,video.source_hash)+'/ready.json');
 if(!object)return null;
 if(object.size>16384){await object.body.cancel();return null;}
 try{
  const d=await new Response(object.body).json() as HlsDescriptor;
  if(d.version!==1||d.revision!==video.source_hash||!/^[a-f0-9-]{36}$/.test(d.generation)||!Number.isFinite(d.duration)||d.duration<=0||d.duration>43200||!Array.isArray(d.renditions)||!d.renditions.length||d.renditions.length>8||!d.renditions.every(r=>Number.isInteger(r.height)&&r.height>=144&&r.height<=1080&&Number.isInteger(r.width)&&r.width>0&&Number.isInteger(r.segments)&&r.segments>0&&r.segments<=10801))return null;
  return d;
 }catch{return null;}
}

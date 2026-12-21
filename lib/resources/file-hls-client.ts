export type FileHlsPlayback={adaptiveSource?:string;adaptiveHeights?:number[];poster?:string};
export function fileHlsPlayback(id:string,info:Record<string,unknown>):FileHlsPlayback{
 if(info.state!=='ready'||!['video/mp4','video/webm'].includes(String(info.mimeType))||typeof info.revision!=='string'||!/^[a-f0-9]{64}$/.test(info.revision)||!/^[a-f0-9-]{36}$/.test(id)||!info.stream||typeof info.stream!=='object')return {};
 const stream=info.stream as {generation?:unknown;heights?:unknown};
 if(typeof stream.generation!=='string'||!/^[a-f0-9-]{36}$/.test(stream.generation)||!Array.isArray(stream.heights)||stream.heights.length===0||stream.heights.length>8||!stream.heights.every(h=>Number.isInteger(h)&&h>=144&&h<=1080))return {};
 const root='/api/resources/'+encodeURIComponent(id)+'/file-hls/'+info.revision+'/'+stream.generation+'/';
 return {adaptiveSource:root+'master.m3u8',adaptiveHeights:stream.heights,poster:root+'poster.jpg'};
}

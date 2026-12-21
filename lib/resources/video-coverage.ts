export type WatchRange=[number,number];
export type WatchSnapshot={duration:number;position:number;capturedAt:number;ranges:WatchRange[]};
export const MAX_WATCH_RANGES=128;
export const MAX_VIDEO_DURATION=604800;
export function mergeWatchRanges(duration:number,...groups:WatchRange[][]):WatchRange[]{
 if(!Number.isFinite(duration)||duration<=0||duration>MAX_VIDEO_DURATION)return [];
 const ordered=groups.flat().filter(r=>Array.isArray(r)&&r.length===2&&r.every(Number.isFinite)).map(([a,b]):WatchRange=>[Math.max(0,Math.min(duration,a)),Math.max(0,Math.min(duration,b))]).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
 const merged:WatchRange[]=[];for(const r of ordered){const last=merged.at(-1);if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else merged.push(r);}
 // Bounded history: drop the smallest disjoint fragments, never invent coverage.
 return merged.length<=MAX_WATCH_RANGES?merged:merged.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0])).slice(0,MAX_WATCH_RANGES).sort((a,b)=>a[0]-b[0]);
}
export function watchSeconds(ranges:WatchRange[]){return ranges.reduce((sum,[a,b])=>sum+b-a,0);}
export function validateWatchSnapshot(value:unknown,now=Date.now()):WatchSnapshot|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Partial<WatchSnapshot>;
 if(typeof v.duration!=='number'||!Number.isFinite(v.duration)||v.duration<=0||v.duration>MAX_VIDEO_DURATION||typeof v.position!=='number'||!Number.isFinite(v.position)||v.position<0||v.position>v.duration||typeof v.capturedAt!=='number'||!Number.isSafeInteger(v.capturedAt)||v.capturedAt<0||v.capturedAt>now+60000||!Array.isArray(v.ranges)||v.ranges.length>MAX_WATCH_RANGES||v.ranges.some(r=>!Array.isArray(r)||r.length!==2||!r.every(Number.isFinite)||r[0]<0||r[1]>v.duration!||r[1]<=r[0]))return null;
 return {duration:v.duration,position:v.position,capturedAt:v.capturedAt,ranges:mergeWatchRanges(v.duration,v.ranges)};
}
export function combineWatchSnapshots(previous:WatchSnapshot|null,next:WatchSnapshot):WatchSnapshot{
 if(!previous)return next;
 // A revision has a stable content duration; tolerate small decoder rounding differences.
 if(Math.abs(previous.duration-next.duration)>Math.max(1,previous.duration*.01))return previous;
 const newest=next.capturedAt>=previous.capturedAt?next:previous;
 const duration=Math.max(previous.duration,next.duration);
 return {duration,position:Math.min(duration,newest.position),capturedAt:newest.capturedAt,ranges:mergeWatchRanges(duration,previous.ranges,next.ranges)};
}

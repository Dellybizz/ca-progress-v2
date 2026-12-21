import {combineWatchSnapshots,mergeWatchRanges,validateWatchSnapshot,type WatchRange,type WatchSnapshot} from './video-coverage';
export type VideoStudy={position:number;markers:number[];completed:boolean;snapshot?:WatchSnapshot};
export const emptyVideoStudy:VideoStudy={position:0,markers:[],completed:false};
export const VIDEO_STUDY_EVENT='ca-video-study-updated';
export function readVideoStudy(key:string):VideoStudy{try{const item=JSON.parse(localStorage.getItem(key)||'null');return item&&Number.isFinite(item.position)&&Array.isArray(item.markers)?{position:Math.max(0,item.position),markers:item.markers.filter((n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0).slice(0,100),completed:item.completed===true,snapshot:validateWatchSnapshot(item.snapshot)??undefined}:emptyVideoStudy;}catch{return emptyVideoStudy;}}
export function writeVideoStudy(key:string,value:VideoStudy){try{localStorage.setItem(key,JSON.stringify(value));window.dispatchEvent(new CustomEvent(VIDEO_STUDY_EVENT,{detail:key}));}catch{/* Playback works without local storage. */}}
function syncTarget(key:string){
 try{const [account,id,revision]=JSON.parse(key.slice('ca:published-video:'.length));if(typeof account==='string'&&typeof id==='string'&&typeof revision==='string'&&/^[a-f0-9]{64}$/i.test(revision))return {url:'/api/resources/'+encodeURIComponent(id)+'/study?revision='+encodeURIComponent(revision),headers:{'X-CA-Study-Account':account,'Content-Type':'application/json'}};}catch{/* Older or invalid key. */}
 return null;
}
// Lifetime is the media session; native played intervals exclude skipped positions and survive mini-player moves.
export function bindVideoResume(video:HTMLVideoElement,key:string){
 let last=0,lastSync=0,initialized=false,disposed=false,started=false,inFlight=false,pending:WatchSnapshot|null=null;
 const target=syncTarget(key);
 function applyRemote(remote:WatchSnapshot){
  const prev=readVideoStudy(key),merged=combineWatchSnapshots(prev.snapshot??null,remote);
  const restorePosition=!started&&video.paused&&video.currentTime<1&&merged.position>0&&Number.isFinite(video.duration)&&merged.position<video.duration-2;
  if(!disposed&&restorePosition)video.currentTime=merged.position;
  writeVideoStudy(key,{...prev,snapshot:merged,position:started?prev.position:merged.position});
 }
 if(target)void fetch(target.url,{headers:target.headers,cache:'no-store'}).then(async response=>{if(!response.ok||disposed)return;const value=validateWatchSnapshot((await response.json()).study);if(value)applyRemote(value);}).catch(()=>{});
 function flush(){
  if(!target||!pending||inFlight)return;const outgoing=pending;pending=null;inFlight=true;lastSync=Date.now();
  void fetch(target.url,{method:'POST',headers:target.headers,body:JSON.stringify(outgoing),keepalive:true}).then(async response=>{if(!response.ok)return;const value=validateWatchSnapshot((await response.json()).study);if(value)applyRemote(value);}).catch(()=>{}).finally(()=>{inFlight=false;if(disposed&&pending)flush();});
 }
 function restore(){if(initialized)return;initialized=true;const saved=readVideoStudy(key);if(video.currentTime<1&&saved.position>0&&Number.isFinite(video.duration)&&saved.position<video.duration-2)video.currentTime=saved.position;}
 function persist(force=false){
  if(!initialized||!Number.isFinite(video.duration)||video.duration<=0||(!force&&Date.now()-last<5000))return;last=Date.now();
  const prev=readVideoStudy(key),played:WatchRange[]=[];
  for(let index=0;index<video.played.length;index++)played.push([video.played.start(index),video.played.end(index)]);
  const position=video.ended?0:Math.min(video.duration,video.currentTime);
  const snapshot=validateWatchSnapshot({position,duration:video.duration,capturedAt:Date.now(),ranges:mergeWatchRanges(video.duration,prev.snapshot?.ranges??[],played)});
  if(!snapshot||!started&&!played.length)return;
  writeVideoStudy(key,{...prev,position,snapshot});
  if(snapshot.ranges.length){pending=snapshot;if(force||Date.now()-lastSync>=15000)flush();}
 }
 const time=()=>persist(),pause=()=>persist(true),ended=()=>persist(true),play=()=>{started=true;};
 video.addEventListener('loadedmetadata',restore);video.addEventListener('timeupdate',time);video.addEventListener('pause',pause);video.addEventListener('ended',ended);video.addEventListener('playing',play);
 if(video.readyState>=1)restore();
 return ()=>{persist(true);disposed=true;flush();video.removeEventListener('loadedmetadata',restore);video.removeEventListener('timeupdate',time);video.removeEventListener('pause',pause);video.removeEventListener('ended',ended);video.removeEventListener('playing',play);};
}

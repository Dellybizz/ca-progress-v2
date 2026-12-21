export type VideoStudy={position:number;markers:number[];completed:boolean};
export const emptyVideoStudy:VideoStudy={position:0,markers:[],completed:false};
export function readVideoStudy(key:string):VideoStudy{try{const item=JSON.parse(localStorage.getItem(key)||'null');return item&&Number.isFinite(item.position)&&Array.isArray(item.markers)?{position:Math.max(0,item.position),markers:item.markers.filter((n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0).slice(0,100),completed:item.completed===true}:emptyVideoStudy;}catch{return emptyVideoStudy;}}
export function writeVideoStudy(key:string,value:VideoStudy){try{localStorage.setItem(key,JSON.stringify(value));}catch{/* Playback works without local storage. */}}
// Lifetime is the media session, not the watch surface: playback in the mini-player also records position.
export function bindVideoResume(video:HTMLVideoElement,key:string){
 let last=0,initialized=false;
 function restore(){if(initialized)return;initialized=true;const saved=readVideoStudy(key);if(video.currentTime<1&&saved.position>0&&Number.isFinite(video.duration)&&saved.position<video.duration-2)video.currentTime=saved.position;}
 function persist(force=false){if(!initialized||!Number.isFinite(video.duration)||(!force&&Date.now()-last<5000))return;last=Date.now();const prev=readVideoStudy(key);writeVideoStudy(key,{...prev,position:video.ended?0:video.currentTime});}
 const time=()=>persist(),pause=()=>persist(true),ended=()=>persist(true);
 video.addEventListener('loadedmetadata',restore);video.addEventListener('timeupdate',time);video.addEventListener('pause',pause);video.addEventListener('ended',ended);
 if(video.readyState>=1)restore();
 return ()=>{persist(true);video.removeEventListener('loadedmetadata',restore);video.removeEventListener('timeupdate',time);video.removeEventListener('pause',pause);video.removeEventListener('ended',ended);};
}

export type VideoQuality={levels:{index:number;height:number}[];selected:number;active:number;pending?:boolean;choose:(index:number)=>void};
type HlsInstance={levels:{height:number}[];manualLevel:number;currentLevel:number;nextLevel:number;on:(event:string,callback:(_event:unknown,data:{fatal?:boolean;level?:number})=>void)=>void;loadSource:(url:string)=>void;attachMedia:(media:HTMLVideoElement)=>void;destroy:()=>void};
type HlsConstructor={new(config:Record<string,unknown>):HlsInstance;isSupported:()=>boolean;Events:{MANIFEST_PARSED:string;LEVEL_SWITCHED:string;ERROR:string}};
type Snapshot={time:number;playing:boolean;rate:number};
const moduleUrl='/viewers/hls/1.6.13/hls.mjs';
let modulePromise:Promise<{default:HlsConstructor}>|undefined;
function loadHls(){return modulePromise??=import(/* webpackIgnore: true */ moduleUrl).catch(e=>{modulePromise=undefined;throw e;});}
export function createAdaptivePlayback(video:HTMLVideoElement,source:string,adaptiveSource:string,heights:readonly number[]=[],load=loadHls){
 let hls:HlsInstance|undefined,disposed=false,fellBack=false,native=false,nativeSelected=-1,quality:VideoQuality|null=null;
 let pendingResume:Snapshot|undefined,nativePending=false;
 const nativeLevels=[...new Set(heights.filter(h=>Number.isInteger(h)&&h>=144&&h<=1080))].sort((a,b)=>a-b).map((height,index)=>({index,height}));
 const listeners=new Set<(value:VideoQuality|null)=>void>();
 const emit=(value:VideoQuality|null)=>{quality=value;for(const listener of listeners)listener(value);};
 const snapshot=():Snapshot=>pendingResume??{time:video.currentTime,playing:!video.paused&&!video.ended,rate:video.playbackRate};
 function restore(){
  const saved=pendingResume;pendingResume=undefined;
  if(!saved||disposed)return;
  if(Number.isFinite(saved.time)&&saved.time>0&&Number.isFinite(video.duration))video.currentTime=Math.min(saved.time,video.duration);
  video.playbackRate=saved.rate;
  if(saved.playing)void video.play().catch(()=>{});
 }
 function detachNative(){
  native=false;nativePending=false;
  video.removeEventListener('error',nativeError);
  video.removeEventListener('loadedmetadata',nativeMetadata);
  video.removeEventListener('resize',publishNative);
 }
 function destroyHls(){const instance=hls;hls=undefined;instance?.destroy();}
 function fallback(){
  if(disposed||fellBack)return;
  const saved=snapshot();fellBack=true;detachNative();destroyHls();emit(null);
  pendingResume=saved;video.addEventListener('loadedmetadata',restore,{once:true});
  video.src=source;
 }
 function publishNative(){
  if(!native||disposed||fellBack)return;
  emit({levels:nativeLevels,selected:nativeSelected,active:nativeLevels.findIndex(level=>level.height===video.videoHeight),pending:nativePending,choose(index){
   if(!native||disposed||nativePending||index===nativeSelected||!Number.isInteger(index)||index< -1||index>=nativeLevels.length)return;
   pendingResume=snapshot();nativeSelected=index;nativePending=true;publishNative();
   // A native HLS client has no standardized quality API. Load the actual
   // authorized variant playlist, retaining the same media element and time.
   video.src=index===-1?adaptiveSource:adaptiveSource.replace(/master\.m3u8$/,'v'+nativeLevels[index].height+'/index.m3u8');
  }});
 }
 function nativeMetadata(){if(!native||disposed)return;nativePending=false;restore();publishNative();}
 function nativeError(){
  if(disposed||fellBack)return;
  // A failed manual rendition may still have a playable adaptive master.
  if(nativeSelected!==-1){pendingResume=snapshot();nativeSelected=-1;nativePending=true;publishNative();video.src=adaptiveSource;}
  else fallback();
 }
 function startNative(resume?:Snapshot){
  if(disposed||fellBack)return;
  destroyHls();native=true;nativeSelected=-1;nativePending=true;pendingResume=resume;
  video.addEventListener('error',nativeError);
  video.addEventListener('loadedmetadata',nativeMetadata);
  video.addEventListener('resize',publishNative);
  publishNative();video.src=adaptiveSource;
 }
 function recover(){
  if(disposed||fellBack)return;
  if(!native&&video.canPlayType('application/vnd.apple.mpegurl'))startNative(snapshot());
  else fallback();
 }
 function publish(){
  if(!hls||disposed||fellBack)return;
  emit({levels:hls.levels.map((l,index)=>({index,height:l.height})),selected:hls.manualLevel,active:hls.currentLevel,choose(index){
   if(!hls||disposed||!Number.isInteger(index)||index< -1||index>=hls.levels.length)return;hls.nextLevel=index;publish();
  }});
 }
 async function start(){
  try{
   // Prefer MSE for smooth, in-buffer quality switches, even on Chromium
   // builds which also advertise a native HLS implementation.
   const {default:Hls}=await load();
   if(disposed)return;
   if(!Hls.isSupported()){
    if(video.canPlayType('application/vnd.apple.mpegurl'))startNative();else fallback();
    return;
   }
   const instance:HlsInstance=new Hls({enableWorker:true,workerPath:'/viewers/hls/1.6.13/hls.worker.js',maxBufferLength:30,maxMaxBufferLength:60,backBufferLength:30,capLevelToPlayerSize:true});
   hls=instance;
   instance.on(Hls.Events.MANIFEST_PARSED,publish);instance.on(Hls.Events.LEVEL_SWITCHED,publish);
   instance.on(Hls.Events.ERROR,(_event,data)=>{if(data.fatal&&hls===instance)recover();});
   instance.attachMedia(video);instance.loadSource(adaptiveSource);
  }catch{if(!disposed){if(video.canPlayType('application/vnd.apple.mpegurl'))startNative();else fallback();}}
 }
 return {start,subscribe(listener:(value:VideoQuality|null)=>void){listeners.add(listener);listener(quality);return ()=>{listeners.delete(listener);};},dispose(){disposed=true;listeners.clear();detachNative();video.removeEventListener('loadedmetadata',restore);pendingResume=undefined;destroyHls();}};
}

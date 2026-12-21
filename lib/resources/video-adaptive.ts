export type VideoQuality={levels:{index:number;height:number}[];selected:number;active:number;choose:(index:number)=>void};
type HlsInstance={levels:{height:number}[];manualLevel:number;currentLevel:number;nextLevel:number;on:(event:string,callback:(_event:unknown,data:{fatal?:boolean;level?:number})=>void)=>void;loadSource:(url:string)=>void;attachMedia:(media:HTMLVideoElement)=>void;destroy:()=>void};
type HlsConstructor={new(config:Record<string,unknown>):HlsInstance;isSupported:()=>boolean;Events:{MANIFEST_PARSED:string;LEVEL_SWITCHED:string;ERROR:string}};
const moduleUrl='/viewers/hls/1.6.13/hls.mjs';
let modulePromise:Promise<{default:HlsConstructor}>|undefined;
export function createAdaptivePlayback(video:HTMLVideoElement,source:string,adaptiveSource:string){
 let hls:HlsInstance|undefined,disposed=false,fellBack=false,quality:VideoQuality|null=null;
 const listeners=new Set<(value:VideoQuality|null)=>void>();
 const emit=(value:VideoQuality|null)=>{quality=value;for(const listener of listeners)listener(value);};
 function fallback(){
  if(disposed||fellBack)return;fellBack=true;
  const time=video.currentTime,wasPlaying=!video.paused;
  hls?.destroy();hls=undefined;emit(null);
  video.removeEventListener('error',fallback);
  const resume=()=>{if(disposed)return;if(Number.isFinite(time)&&time>0)video.currentTime=Math.min(time,video.duration);if(wasPlaying)void video.play().catch(()=>{});};
  video.addEventListener('loadedmetadata',resume,{once:true});
  video.src=source;
 }
 function publish(){
  if(!hls||disposed||fellBack)return;
  emit({levels:hls.levels.map((l,index)=>({index,height:l.height})),selected:hls.manualLevel,active:hls.currentLevel,choose(index){
   if(!hls||disposed||index< -1||index>=hls.levels.length)return;hls.nextLevel=index;publish();
  }});
 }
 async function start(){
  try{
   if(video.canPlayType('application/vnd.apple.mpegurl')){
    video.addEventListener('error',fallback,{once:true});video.src=adaptiveSource;return;
   }
   const {default:Hls}=await (modulePromise??=import(/* webpackIgnore: true */ moduleUrl).catch(e=>{modulePromise=undefined;throw e;}));
   if(disposed)return;
   if(!Hls.isSupported()){fallback();return;}
   const instance:HlsInstance=new Hls({enableWorker:true,workerPath:'/viewers/hls/1.6.13/hls.worker.js',maxBufferLength:30,maxMaxBufferLength:60,backBufferLength:30,capLevelToPlayerSize:true});
   hls=instance;
   instance.on(Hls.Events.MANIFEST_PARSED,publish);instance.on(Hls.Events.LEVEL_SWITCHED,publish);
   instance.on(Hls.Events.ERROR,(_event,data)=>{if(data.fatal)fallback();});
   instance.loadSource(adaptiveSource);instance.attachMedia(video);
  }catch{fallback();}
 }
 return {start,subscribe(listener:(value:VideoQuality|null)=>void){listeners.add(listener);listener(quality);return ()=>{listeners.delete(listener);};},dispose(){disposed=true;listeners.clear();video.removeEventListener('error',fallback);hls?.destroy();hls=undefined;}};
}

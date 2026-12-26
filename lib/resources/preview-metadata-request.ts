type PreviewInfo = {
 canManage?:boolean;downloadOnly?:boolean;state?:string;mimeType?:string;revision?:string;
 message?:string;error?:string;text?:string;stream?:unknown;hasThumbnail?:boolean;sourceBytes?:number;
};
type PreviewResponse = {ok:boolean;status:number;info:PreviewInfo};
type PendingPreview = {controller:AbortController;result:Promise<PreviewResponse>;readers:number};

const pending = new Map<string, PendingPreview>();

async function requestPreview(id:string,signal:AbortSignal):Promise<PreviewResponse>{
 const response=await fetch('/api/resources/'+encodeURIComponent(id)+'/preview?text=1',{signal,cache:'no-store'});
 const info=await response.json().catch(()=>({})) as PreviewInfo;
 return {ok:response.ok,status:response.status,info};
}

/** Share only overlapping reads for the same signed-in account and file. */
export function requestPreviewMetadata(owner:string,id:string,signal:AbortSignal):Promise<PreviewResponse>{
 if(signal.aborted)return Promise.reject(signal.reason);
 if(!owner)return requestPreview(id,signal);
 const key=JSON.stringify([owner,id]);
 let entry=pending.get(key);
 if(!entry){
  const controller=new AbortController();
  const result=requestPreview(id,controller.signal).finally(()=>{
   if(pending.get(key)?.controller===controller)pending.delete(key);
  });
  entry={controller,result,readers:0};
  pending.set(key,entry);
 }
 const shared=entry;
 shared.readers++;
 return new Promise((resolve,reject)=>{
  const release=()=>{
   signal.removeEventListener('abort',abort);
   shared.readers--;
   if(shared.readers===0&&pending.get(key)===shared){
    pending.delete(key);
    shared.controller.abort();
   }
  };
  const abort=()=>{release();reject(signal.reason);};
  signal.addEventListener('abort',abort,{once:true});
  void shared.result.then(value=>{
   if(!signal.aborted){release();resolve(value);}
  },error=>{
   if(!signal.aborted){release();reject(error);}
  });
 });
}

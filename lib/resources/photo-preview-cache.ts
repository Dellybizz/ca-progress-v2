/** Browser-memory only. Call get only after fresh access and revision verification. */
const MAX_BYTES=40*1024*1024,MAX_ENTRIES=12,TTL=5*60*1000;
type Entry={revision:string;blob:Blob;expires:number};
export function createPhotoPreviewCache(now=()=>Date.now(),maxBytes=MAX_BYTES,maxEntries=MAX_ENTRIES,ttl=TTL){
 let account='',bytes=0;const entries=new Map<string,Entry>();
 function remove(id:string){const entry=entries.get(id);if(entry){bytes-=entry.blob.size;entries.delete(id);}}
 function clear(){entries.clear();bytes=0;}
 function selectAccount(owner:string){if(account!==owner){clear();account=owner;}}
 function prune(){const time=now();for(const [id,entry] of entries)if(entry.expires<=time)remove(id);}
 function get(owner:string,id:string,revision:string){
  selectAccount(owner);prune();if(!owner||!revision)return undefined;
  const entry=entries.get(id);if(!entry)return undefined;
  if(entry.revision!==revision){remove(id);return undefined;}
  // Move to the end of the LRU without extending the bounded retention time.
  entries.delete(id);entries.set(id,entry);return entry.blob;
 }
 function put(owner:string,id:string,revision:string,blob:Blob){
  selectAccount(owner);prune();remove(id);
  if(!owner||!revision||!blob.type.startsWith('image/')||blob.size===0||blob.size>maxBytes||maxEntries<1)return;
  entries.set(id,{revision,blob,expires:now()+ttl});bytes+=blob.size;
  while(bytes>maxBytes||entries.size>maxEntries){const first=entries.keys().next();if(first.done)break;remove(first.value);}
 }
 function invalidate(owner:string,id:string){if(account===owner)remove(id);}
 return {get,put,invalidate,selectAccount,clear};
}
export const photoPreviewCache=createPhotoPreviewCache();

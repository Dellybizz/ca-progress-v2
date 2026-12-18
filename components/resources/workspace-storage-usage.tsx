'use client';
import {useEffect,useState} from 'react';
import {parseStorageUsage,type WorkspaceStorageUsage as Usage} from '@/lib/resources/quick-preview';
const formatBytes=(bytes:number)=>bytes>=1073741824?(bytes/1073741824).toFixed(2)+' GB':bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':bytes>=1024?(bytes/1024).toFixed(1)+' KB':bytes+' B';
export function WorkspaceStorageUsage({online,refresh}:{online:boolean;refresh:number}){
 const [usage,setUsage]=useState<Usage|null>(null),[failure,setFailure]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!online)return;
  let active=true;const controller=new AbortController();
  void fetch('/api/v1/resources/workspace?storage=1',{signal:controller.signal,cache:'no-store'}).then(async response=>{
   if(!response.ok)throw Error('Storage usage unavailable.');
   const data=parseStorageUsage(await response.json());
   if(active){setUsage(data);setFailure(false);}
  }).catch(()=>{if(active){setFailure(true);setUsage(null);}});
  return()=>{active=false;controller.abort();};
 },[online,refresh,attempt]);
 return <section className="fm-storage-usage" aria-label="Account file storage">
  <strong>Storage</strong>{!online?<span>Connect to check usage.</span>:failure?<span>Unavailable <button type="button" onClick={()=>{setFailure(false);setAttempt(value=>value+1);}}>Retry</button></span>:!usage?<span role="status">Checking usage…</span>:<><span>{formatBytes(usage.usedBytes)} used of {formatBytes(usage.limitBytes)}</span>{usage.limitBytes>0?<progress max={usage.limitBytes} value={Math.min(usage.usedBytes,usage.limitBytes)} aria-label="Storage quota used"/>:null}{!usage.allowed?<span>Upload allowance unavailable</span>:null}</>}
  <small>Uploads and test attachments, including retained files.</small>
 </section>;
}

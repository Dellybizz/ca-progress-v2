// Dedicated trusted Linux compute host. No media, filenames, or credentials in logs.
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createTranscodeQueue} from './video-transcode-queue.mjs';

export function validReady(value,revision){
 return value?.version===1&&value.revision===revision&&/^[a-f0-9-]{36}$/.test(value.generation)&&Number.isFinite(value.duration)&&value.duration>0&&value.duration<=43200&&Array.isArray(value.renditions)&&value.renditions.length>0&&value.renditions.length<=8&&value.renditions.every(r=>Number.isInteger(r.height)&&r.height>=144&&r.height<=1080&&Number.isInteger(r.width)&&r.width>0&&Number.isInteger(r.segments)&&r.segments>0&&r.segments<=10801);
}
export async function runOne({queue,readReady,encode,leaseSeconds}){
 await queue.discover();
 const job=await queue.claim(leaseSeconds);
 if(!job)return 'idle';
 try{
  if(!validReady(await readReady(job),job.source_hash)){
   await encode(job);
   if(!validReady(await readReady(job),job.source_hash))throw Error('Ready pointer missing');
  }
  if(!(await queue.finish(job,true)).length)return 'lease_lost';
  return 'ready';
 }catch{
  await queue.finish(job,false,'processing_failed');
  return 'retry_or_failed';
 }
}
function number(name,defaultValue,min,max){
 const raw=process.env[name]??String(defaultValue),value=Number(raw);
 if(!Number.isSafeInteger(value)||value<min||value>max)throw Error('Invalid '+name);
 return value;
}
async function main(){
 const {CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:token,VIDEO_D1_DATABASE_ID:database,VIDEO_R2_BUCKET:bucket}=process.env;
 if(!account||!token||!database||!bucket)throw Error('Missing Cloudflare transcoder configuration');
 const once=process.argv.includes('--once'),timeoutSeconds=number('VIDEO_JOB_TIMEOUT_SECONDS',7200,30,21600),pollSeconds=number('VIDEO_POLL_SECONDS',60,15,3600);
 const base='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account);
 const request=(path,options={})=>fetch(base+path,{...options,headers:{Authorization:'Bearer '+token,...options.headers},signal:AbortSignal.timeout(60000)});
 const query=async(sql,params)=>{
  const r=await request('/d1/database/'+encodeURIComponent(database)+'/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql,params})});
  if(!r.ok)throw Error('D1 unavailable');
  const body=await r.json();
  if(!body.success||body.result?.[0]?.success===false||!Array.isArray(body.result?.[0]?.results))throw Error('D1 query failed');
  return body.result[0].results;
 };
 const readReady=async job=>{
  const key='video-hls/'+job.resource_id+'/'+job.source_hash+'/ready.json';
  const r=await request('/r2/buckets/'+encodeURIComponent(bucket)+'/objects/'+encodeURIComponent(key));
  if(r.status===404)return null;
  if(!r.ok)throw Error('R2 unavailable');
  if(Number(r.headers.get('Content-Length'))>16384)throw Error('Invalid readiness pointer');
  const value=await r.text();
  if(value.length>16384)throw Error('Invalid readiness pointer');
  try{return JSON.parse(value);}catch{return null;}
 };
 let stopping=false,activeChild=null;
 const terminate=()=>{stopping=true;if(activeChild)try{process.kill(-activeChild.pid,'SIGKILL');}catch{/* child already exited */}};
 process.on('SIGTERM',terminate);process.on('SIGINT',terminate);
 const encode=async job=>{
  if(stopping)throw Error('Stopping');
  const scratch=await mkdtemp(join(tmpdir(),'cp-transcode-job-'));
  try{
   await new Promise((resolvePromise,reject)=>{
    const child=spawn(process.execPath,[fileURLToPath(new URL('./publish-video-hls.mjs',import.meta.url)),job.resource_id,job.source_hash,'--file'],{detached:true,stdio:'ignore',env:{...process.env,TMPDIR:scratch,VIDEO_JOB_LEASE:job.lease_id}});
    activeChild=child;
    const timer=setTimeout(()=>{if(child.pid)try{process.kill(-child.pid,'SIGKILL');}catch{/* exited */}},timeoutSeconds*1000);
    child.once('error',reject);
    child.once('close',code=>{clearTimeout(timer);activeChild=null;if(code===0)resolvePromise();else reject(Error('Encoding failed'));});
   });
  }finally{await rm(scratch,{recursive:true,force:true});}
 };
 const queue=createTranscodeQueue(query,bucket);
 do{
  try{const result=await runOne({queue,readReady,encode,leaseSeconds:timeoutSeconds+180});console.log(JSON.stringify({event:'video_transcode',result}));}
  catch{console.error(JSON.stringify({event:'video_transcode',result:'service_unavailable'}));if(once)process.exitCode=1;}
  if(!once&&!stopping)await delay(pollSeconds*1000);
 }while(!once&&!stopping);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await main();

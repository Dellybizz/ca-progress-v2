'use client';

import {WORD_PREVIEW_MAX_BYTES,wordPreviewFormat} from './media-kind';
import {requestPreviewMetadata} from './preview-metadata-request';

export const wordWorkspaceOrigin='https://ca-progress-ooxml-workspace.habeebaasif622.workers.dev';
export const wordWorkspaceUrl=wordWorkspaceOrigin+'/try/?mode=resource';
const hold=3*60_000;
const limit=4;
const smallFile=1024*1024;
const files=new Map<string,{bytes:ArrayBuffer;until:number}>();
const covers=new Map<string,{blob:Blob;until:number}>();
const pending=new Map<string,Promise<ArrayBuffer>>();
export const wordFirstPageChange='ca-word-first-page-cached';
let account='';
let warmController:AbortController|undefined;
let warmAfter=0;

export function selectWordPreviewAccount(owner:string){
 if(account===owner)return;
 warmController?.abort();
 warmController=undefined;
 warmAfter=0;
 account=owner;
 files.clear();
 covers.clear();
 pending.clear();
}
function retain<T>(map:Map<string,T>,key:string,value:T){
 map.delete(key);
 map.set(key,value);
 if(map.size>limit){const first=map.keys().next().value;if(first)map.delete(first);}
}
export function wordFirstPage(owner:string,source:string){
 selectWordPreviewAccount(owner);
 const item=covers.get(source);
 return item&&item.until>Date.now()?item.blob:undefined;
}
export function rememberWordFirstPage(owner:string,source:string,blob:Blob){
 if(owner&&account===owner&&!source.startsWith('blob:')&&blob.size>0&&blob.size<=512*1024&&['image/webp','image/png'].includes(blob.type)){
  retain(covers,source,{blob,until:Date.now()+hold});
  window.dispatchEvent(new Event(wordFirstPageChange));
 }
}
async function readWordBytes(source:string,signal?:AbortSignal,maxBytes=WORD_PREVIEW_MAX_BYTES){
 const response=await fetch(source,{signal,cache:'no-store'});
 if(!response.ok||!response.body)throw Error('The verified Word file is unavailable.');
 const reader=response.body.getReader();
 const chunks:Uint8Array[]=[];
 let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>maxBytes)throw Error('The Word file exceeds the preview byte limit.');
   chunks.push(value);
  }
 }finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);
 let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return bytes.buffer;
}
export async function loadWordPreviewBytes(owner:string,source:string,signal:AbortSignal){
 selectWordPreviewAccount(owner);
 const saved=files.get(source);
 const bytes=saved&&saved.until>Date.now()?saved.bytes:await (pending.get(source)?.catch(()=>readWordBytes(source,signal))??readWordBytes(source,signal));
 if(signal.aborted||account!==owner)throw new DOMException('Preview cancelled','AbortError');
 if(owner&&account===owner&&!source.startsWith('blob:'))retain(files,source,{bytes,until:Date.now()+hold});
 return bytes.slice(0);
}
export async function warmWordFirstPage(owner:string,id:string,filename:string){
 if(!owner)return;
 selectWordPreviewAccount(owner);
 if(warmController||Date.now()<warmAfter)return;
 warmAfter=Date.now()+850;
 const controller=new AbortController();
 warmController=controller;
 const timeout=window.setTimeout(()=>controller.abort(),12000);
 try{
  const path='/api/resources/'+encodeURIComponent(id);
  const {ok,info}=await requestPreviewMetadata(owner,id,controller.signal);
  if(!ok||account!==owner)return;
  if(typeof info.sourceBytes==='number'&&info.sourceBytes>smallFile)return;
  const format=wordPreviewFormat(typeof info.mimeType==='string'?info.mimeType:'');
  if(!format||info.canManage!==true||(info.state!=='ready'&&info.state!=='unsupported')||info.downloadOnly||typeof info.revision!=='string'||!info.revision)return;
  const source=path+'/access?preview=1&revision='+encodeURIComponent(info.revision);
  if(wordFirstPage(owner,source))return;
  await preloadFrame(owner,source,format,filename,controller.signal);
 }catch{/* Speculative previews must never block opening a file. */}
 finally{window.clearTimeout(timeout);if(warmController===controller)warmController=undefined;}
}
async function preloadFrame(owner:string,source:string,format:string,filename:string,signal:AbortSignal){
 if(signal.aborted||owner!==account)return;
 const existing=files.get(source);
 const work=existing&&existing.until>Date.now()?Promise.resolve(existing.bytes):pending.get(source)??readWordBytes(source,signal,smallFile);
 pending.set(source,work);
 const frame=document.createElement('iframe');
 frame.src=wordWorkspaceUrl;
 frame.sandbox.add('allow-scripts','allow-same-origin');
 frame.referrerPolicy='no-referrer';
 frame.tabIndex=-1;
 frame.setAttribute('aria-hidden','true');
 Object.assign(frame.style,{position:'fixed',top:'0',left:'-2000px',width:'850px',height:'720px',visibility:'hidden',pointerEvents:'none'});
 try{
  const result=new Promise<boolean>(resolve=>{
   let sent=false;
   const ping=()=>frame.contentWindow?.postMessage({type:'ca-word-ping'},wordWorkspaceOrigin);
   const finish=(complete:boolean)=>{
    window.clearInterval(poll);
    window.removeEventListener('message',receive);
    signal.removeEventListener('abort',abort);
    resolve(complete);
   };
   const abort=()=>finish(false);
   const receive=(event:MessageEvent)=>{
    if(event.source!==frame.contentWindow||event.origin!==wordWorkspaceOrigin||owner!==account)return;
    if(event.data?.type==='ca-word-ready'&&!sent){
     sent=true;
     void work.then(bytes=>{
      if(signal.aborted||owner!==account||bytes.byteLength>smallFile){finish(false);return;}
      retain(files,source,{bytes,until:Date.now()+hold});
      const copy=bytes.slice(0);
      frame.contentWindow?.postMessage({type:'ca-word-open',filename,format,buffer:copy,firstPageOnly:true},wordWorkspaceOrigin,[copy]);
     }).catch(abort);
    }
    if(event.data?.type==='ca-word-first-page'&&event.data.blob instanceof Blob){
     rememberWordFirstPage(owner,source,event.data.blob);
     finish(true);
    }else if(event.data?.type==='ca-word-error')finish(false);
   };
   const poll=window.setInterval(ping,400);
   window.addEventListener('message',receive);
   signal.addEventListener('abort',abort,{once:true});
   frame.addEventListener('load',ping,{once:true});
   void work.catch(abort);
   document.body.append(frame);
  });
  return await result;
 }catch{return false;}
 finally{frame.remove();if(pending.get(source)===work)pending.delete(source);}
}

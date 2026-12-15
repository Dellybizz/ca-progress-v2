'use client';
import type {NoteBenchmarkRecorder} from '@/lib/notes/performance-benchmark';
import type {NoteSaveMeasurement} from './note-benchmark';
import {gzipIfSmaller, NOTE_GZIP_TYPE} from "@/lib/notes/lossless-codec";
import {noteBytes} from '@/lib/notes/benchmark';
import { createNoteDelta } from "@/lib/notes/document-delta";
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {invalidateWorkspacePages} from '@/lib/resources/workspace-page-cache';
import {getNoteDraftCheckpoints,putNoteDraftCheckpoint,getOfflineMutationResult} from '@/lib/offline/database';
import {offlineMutationFetch} from '@/lib/offline/mutation';
import {HIERARCHY_EDITOR_CAPABILITY,ACCOUNTING_EDITOR_CAPABILITY,WORKING_NOTES_CAPABILITY,OBJECT_MANIPULATION_CAPABILITY,DENSE_INK_CAPABILITY} from '@/lib/notes/hierarchy-compatibility';
import type {StructuredNote} from '@/lib/notes/structured-document';
import {noteStudyScope} from '@/lib/notes/study-scope';

export type NoteSnapshot={title:string;document:StructuredNote;subjectId:string|null;chapterId:string|null;topicId:string|null;tags:string[];visibility:'private'|'shared';resourceIds:string[];sourceMessageId:string|null};
export type NoteDraft={format:2;ownerId:string;contextKey:string;updatedAt:string;savedId:string|null;serverRevision:number|undefined;snapshot:NoteSnapshot;version:number;cloudVersion:number;baseline?:Record<string,unknown>|null;queuedReceipt?:string|null;baseDocumentRevision?:string|null};
type Options={ownerId:string|null|undefined;contextKey:string;draftId:string;noteId?:string;revision?:number;initialDocument?:StructuredNote|null;baseline?:Record<string,unknown>|null;enabled:boolean;snapshot:()=>NoteSnapshot;onDirtyChange?:(value:boolean)=>void;onSaved?:()=>void;benchmark?:NoteBenchmarkRecorder;onMeasureSave?:(measurement:NoteSaveMeasurement)=>void};
export function useNotePersistence(options:Options){
 const scope=noteStudyScope(options.contextKey,options.ownerId);
 const latest=useRef(options);useLayoutEffect(()=>{latest.current=options;});
 const identity=useRef({owner:options.ownerId,context:scope}),id=useRef(options.noteId??null),revision=useRef(options.revision),version=useRef(0),cloudVersion=useRef(0),localVersion=useRef(0),writing=useRef(Promise.resolve()),saving=useRef<Promise<boolean>|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),mounted=useRef(true),conflicted=useRef(false);
 const newestCheckpoint=useRef(0);
 const draftTimer=useRef<ReturnType<typeof setTimeout>|null>(null),draftDeadline=useRef<ReturnType<typeof setTimeout>|null>(null);
 const cloudDocument=useRef(options.initialDocument??null);
 const baseDocumentRevision=useRef(options.initialDocument?.revisionId??null);
 const baseline=useRef(options.baseline??null),queuedReceipt=useRef<string|null>(null);
 const [status,setStatus]=useState<'ready'|'editing'|'saved'|'device'|'saving'|'error'>('ready'),[error,setError]=useState(''),[recovery,setRecovery]=useState<NoteDraft|null>(null),[savedId,setSavedId]=useState(options.noteId??null);
 const key=`typed-note-draft:${scope}:${options.draftId}`;
 const sameIdentity=()=>latest.current.ownerId===identity.current.owner&&noteStudyScope(latest.current.contextKey,latest.current.ownerId)===identity.current.context;
 const persist=async(snapshot?:NoteSnapshot)=>{
  if(draftTimer.current){clearTimeout(draftTimer.current);draftTimer.current=null;}
  if(draftDeadline.current){clearTimeout(draftDeadline.current);draftDeadline.current=null;}
  if(!sameIdentity()||!latest.current.ownerId)return Promise.reject(Error('Your account or study profile changed. Reopen the note before saving.'));
  const captured=version.current,owner=latest.current.ownerId;
  const draft:NoteDraft={format:2,ownerId:owner,contextKey:identity.current.context,updatedAt:new Date().toISOString(),savedId:id.current,serverRevision:revision.current,snapshot:snapshot??latest.current.snapshot(),version:captured,cloudVersion:cloudVersion.current,baseline:baseline.current,queuedReceipt:queuedReceipt.current,baseDocumentRevision:baseDocumentRevision.current};
  const checkpoint=++newestCheckpoint.current;
  writing.current=writing.current.catch(()=>undefined).then(async()=>{
   if(checkpoint!==newestCheckpoint.current)return;
   const began=performance.now();
   try{await putNoteDraftCheckpoint(owner,key,draft);}
   finally{latest.current.benchmark?.time('device checkpoint',performance.now()-began);}
   localVersion.current=Math.max(localVersion.current,captured);
  });
  return writing.current;
 };
 const save=async(manual=false):Promise<boolean>=>{
  if(saving.current){const pending=saving.current;const ok=await pending;if(!ok)return false;if(saving.current===pending)saving.current=null;if(version.current!==cloudVersion.current)return save(manual);if(manual)latest.current.onSaved?.();return true;}
  if(!latest.current.enabled||!sameIdentity())return false;
  if(conflicted.current){setError('A newer saved note exists. Your device draft is safe. Reopen the saved note before continuing.');return false;}
  if(!version.current||version.current===cloudVersion.current){if(manual)latest.current.onSaved?.();return true;}
  const work=(async()=>{
   const captured=version.current;
   const began=performance.now();
   const benchmark=latest.current.benchmark;
   benchmark?.record('save started',{manual});
   try{
    const snapshot=latest.current.snapshot();
    const checkpointed=await persist(snapshot).then(()=>localVersion.current>=captured,()=>false);if(!sameIdentity())return false;
    if(manual&&mounted.current)setStatus('saving');
    if(queuedReceipt.current){const receipt=await getOfflineMutationResult(latest.current.ownerId!,queuedReceipt.current);if(receipt?.data._offlineBaseline){baseline.current=receipt.data._offlineBaseline as Record<string,unknown>;queuedReceipt.current=null;}}
    const requestBody={...snapshot,editorCapabilities:[HIERARCHY_EDITOR_CAPABILITY,ACCOUNTING_EDITOR_CAPABILITY,WORKING_NOTES_CAPABILITY,OBJECT_MANIPULATION_CAPABILITY,DENSE_INK_CAPABILITY],bodyHtml:'',id:id.current,clientId:options.draftId,expectedRevision:revision.current,expectedOwnerId:identity.current.owner,expectedContextKey:identity.current.context};
    const serialized = JSON.stringify(snapshot.document);
    const delta = checkpointed && navigator.onLine && id.current && typeof revision.current === "number" &&
      !queuedReceipt.current && snapshot.visibility === "private" && cloudDocument.current && serialized.length > 128 * 1024
      ? createNoteDelta(cloudDocument.current, snapshot.document) : null;
    const useDelta = delta && JSON.stringify(delta).length < serialized.length;
    const uploadChunks = snapshot.visibility === 'private' && new TextEncoder().encode(serialized).length > 128 * 1024;
    if (uploadChunks && !checkpointed) throw Error('This device could not store the draft. Keep the note open and retry before leaving.');
    if (uploadChunks && !navigator.onLine) throw Error('You are offline. The full draft is saved on this device and will retry when you reconnect.');
    const directBody = useDelta || uploadChunks
      ? JSON.stringify(useDelta ? { ...requestBody, document: undefined, documentDelta: delta, expectedNoteBaseline: baseline.current } : requestBody)
      : null;
    const compressStart=performance.now();
    const compressed = directBody === null ? null : await gzipIfSmaller(new Blob([directBody]));
    if(directBody!==null)benchmark?.time('save compression',performance.now()-compressStart);
    if (!sameIdentity()) return false;
    if(directBody!==null)latest.current.onMeasureSave?.({
      bytes:compressed?.size ?? noteBytes(directBody),
      ...(compressed ? {uncompressedBytes: noteBytes(directBody)} : {}),
      transport:`${useDelta?'Document delta':'Full snapshot'}${compressed?' (gzip)':''}`,
    });
    const requestStarted=performance.now();
    const result = directBody!==null
      ? { response: await fetch("/api/notes", { method: "POST", headers: { "Content-Type": compressed ? NOTE_GZIP_TYPE : "application/json" },
          body: compressed ?? directBody }).catch(()=>{throw Error('The upload connection was interrupted. Your draft is saved on this device.');}),
          queued: false, idempotencyKey: "" }
      : await offlineMutationFetch(latest.current.ownerId!, '/api/v1/notes', requestBody, {}, baseline.current);
    benchmark?.time('save request',performance.now()-requestStarted);
    benchmark?.record('save response',{status:result.response.status,queued:result.queued});
    if(directBody===null&&'body' in result)latest.current.onMeasureSave?.({bytes:noteBytes(JSON.stringify(result.body)),transport:'Save mutation'});
    const payload=await result.response.json().catch(()=>{throw Error('The server did not return a Notes save receipt. Reopen the note to check whether it saved.');}) as {id?:string;noteRevision?:number;error?:string;code?:string;_offlineBaseline?:Record<string,unknown>};
    if(!sameIdentity())return false;
    if(result.response.status===409&&payload.id&&!id.current){id.current=payload.id;revision.current=payload.noteRevision;await persist();throw Error('The earlier draft was saved. Press Save to include your latest changes.');}
    if(!result.response.ok||!payload.id){if(payload.code==='NOTE_REVISION_CONFLICT'||payload.code==='NOTE_EDITOR_REQUIRED')conflicted.current=true;throw Error(payload.error??`The cloud save failed (HTTP ${result.response.status}).`);}
    id.current=payload.id;if(typeof payload.noteRevision==='number')revision.current=payload.noteRevision;
    cloudDocument.current=result.queued?null:snapshot.document;
    baseDocumentRevision.current=result.queued?null:snapshot.document.revisionId;
    if(payload._offlineBaseline)baseline.current=payload._offlineBaseline;
    queuedReceipt.current=result.queued?result.idempotencyKey:null;
    cloudVersion.current=captured;
    invalidateWorkspacePages(JSON.stringify([identity.current.owner??'guest',latest.current.contextKey]));
    // A later edit stays in the draft, even if it arrived during this request.
    await persist(version.current===captured?snapshot:undefined).catch(()=>undefined);
    if(mounted.current){setSavedId(payload.id);setError('');setStatus(version.current===captured?(result.queued?'device':'saved'):'editing');}
    latest.current.onDirtyChange?.(version.current!==captured);
    if(manual&&version.current===captured)latest.current.onSaved?.();
    return true;
   }catch(caught){benchmark?.record('save failed');if(mounted.current&&sameIdentity()){setError(caught instanceof Error?caught.message:'The note could not be saved. Your draft is retained.');setStatus('error');}return false;}
   finally{benchmark?.time('save total',performance.now()-began);}
  })();
  saving.current=work;const ok=await work;if(saving.current===work)saving.current=null;
  if(ok&&version.current!==cloudVersion.current&&!conflicted.current){if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>void save(),1000);}
  return ok;
 };
 const changed=()=>{
  version.current++;latest.current.onDirtyChange?.(true);setStatus('editing');
  if(draftTimer.current)clearTimeout(draftTimer.current);
  const writeDraft=()=>void persist().catch(caught=>{if(mounted.current){setError(caught instanceof Error?caught.message:'Device draft storage is unavailable. Keep this note open.');setStatus('error');}});
  draftTimer.current=setTimeout(writeDraft,150);
  if(!draftDeadline.current)draftDeadline.current=setTimeout(writeDraft,1000);
  if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>void save(),1800);
 };
 useEffect(()=>{
  mounted.current=true;let active=true;
  if(options.ownerId)getNoteDraftCheckpoints<NoteDraft>(options.ownerId,options.draftId).then(drafts=>{
   if(!active)return;
   const draft=drafts.filter(candidate=>candidate?.format===2&&candidate.ownerId===options.ownerId&&noteStudyScope(candidate.contextKey,options.ownerId)===scope)
    .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];
   // A reload can land after D1 committed and before the browser got its reply.
   // Revision IDs are regenerated for editor changes, including note metadata.
   if(draft?.savedId && draft.savedId===options.noteId && !draft.queuedReceipt &&
      draft.snapshot.document.revisionId===options.initialDocument?.revisionId){
    return;
   }
   if(draft&&(draft.version>draft.cloudVersion||draft.queuedReceipt||!options.noteId))setRecovery(draft);
  }).catch(()=>{if(active)setError('Device draft recovery is unavailable. Keep this note open until saved.');});
  const guard=(event:BeforeUnloadEvent)=>{if(version.current>localVersion.current){event.preventDefault();event.returnValue='';}};
  const flushDraft=()=>{if(version.current>localVersion.current)void persist().catch(()=>undefined);};
  const hidden=()=>{if(document.visibilityState==='hidden')flushDraft();};
  const online=()=>{if(version.current!==cloudVersion.current)void save();};
  window.addEventListener('pagehide',flushDraft);document.addEventListener('visibilitychange',hidden);
  window.addEventListener('beforeunload',guard);window.addEventListener('online',online);
  return()=>{flushDraft();if(draftTimer.current)clearTimeout(draftTimer.current);if(draftDeadline.current)clearTimeout(draftDeadline.current);window.removeEventListener('pagehide',flushDraft);document.removeEventListener('visibilitychange',hidden);active=false;mounted.current=false;if(timer.current)clearTimeout(timer.current);window.removeEventListener('beforeunload',guard);window.removeEventListener('online',online);};
 // Draft identity is fixed for the lifetime of an editor instance.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,options.ownerId,options.draftId,scope]);
 const acceptRecovery=(draft:NoteDraft)=>{
  const current=latest.current;
  const sameBase=Boolean(draft.savedId && draft.savedId===current.noteId && !draft.queuedReceipt &&
    draft.baseDocumentRevision && draft.baseDocumentRevision===current.initialDocument?.revisionId &&
    typeof current.revision==="number" && (draft.serverRevision===current.revision ||
      (draft.baseline && current.baseline && ["title","body_html","subject_id","chapter_id","visibility","updated_at"]
        .every(key=>draft.baseline?.[key]===current.baseline?.[key]))));
  cloudDocument.current=sameBase?current.initialDocument??null:null;
  baseDocumentRevision.current=draft.baseDocumentRevision??null;
  id.current=draft.savedId;revision.current=sameBase?current.revision:draft.serverRevision;baseline.current=(sameBase?current.baseline:draft.baseline)??null;queuedReceipt.current=draft.queuedReceipt??null;version.current=Math.max(version.current,draft.version);cloudVersion.current=draft.cloudVersion;setRecovery(null);setSavedId(draft.savedId);conflicted.current=false;changed();};
 return {changed,save,status,error,recovery,acceptRecovery,dismissRecovery:()=>setRecovery(null),savedId,hasChanges:()=>version.current>0};
}

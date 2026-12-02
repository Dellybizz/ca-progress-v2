import { integer } from "./templates.mjs";
import { inspectResponse,scoreFrozenPaper,selectedItems,validateManifest } from "./scoring.mjs";

const transitions = {
  created:new Set(["ready","cancel","invalidate"]),
  ready:new Set(["start","cancel","invalidate"]),
  in_progress:new Set(["save","choices","submit","expire","takeover","cancel","invalidate"]),
  submitted:new Set(["evaluate","invalidate"]),
  expired:new Set(["evaluate","invalidate"]),
  evaluating:new Set(["finish-evaluation","invalidate"]),
  evaluated:new Set(["release","invalidate"]),
  result_released:new Set(),
  cancelled:new Set(),
  invalidated:new Set(),
};

export function createAttempt({id,userId,publication,attemptOrdinal,previousClosedAt=null,now}) {
  if (!id||!userId||!publication?.id||!integer(publication?.revision,1)||!integer(attemptOrdinal,1)
    ||!integer(now)||(attemptOrdinal>1&&!integer(previousClosedAt))||(previousClosedAt!==null&&!integer(previousClosedAt))) throw new Error("Invalid attempt identity");
  return {id,userId,publication:structuredClone(publication),attemptOrdinal,previousClosedAt,state:"created",revision:0,
    startedAt:null,deadline:null,submittedAt:null,deviceGeneration:0,deviceSession:null,manifest:null,
    responses:{},selections:{},receipts:{},result:null,lastEventAt:now};
}

export function testAnswerAllowed(attempt,{userId,now,activeStrictTest,expectedAnswerId}={}) {
  if (!attempt||!userId||!integer(now)||activeStrictTest!==false||!expectedAnswerId||attempt.userId!==userId||attempt.state!=="result_released") return false;
  const policy=attempt.manifest?.template.release;
  if (!policy||policy.answers==="never") return false;
  if (policy.answers==="scheduled"&&now<policy.answersAt) return false;
  return attempt.manifest.items.some(item=>item.answerId===expectedAnswerId);
}

export function genericAnswerAllowed(context) {
  return Boolean(context.userId&&context.activeStrictTest===false);
}

export function questionOnlyManifest(attempt) {
  const manifest=attempt.manifest;
  if (!manifest) return null;
  return {id:manifest.id,revision:manifest.revision,deadline:attempt.deadline,
    marksHalf:manifest.template.marksHalf,
    instructions:manifest.template.source?.instructions??null,
    choices:(manifest.choices??[]).map(group=>({id:group.id,choose:group.choose,itemKeys:[...group.itemKeys]})),
    items:manifest.items.map(item=>({key:item.key,questionId:item.questionId,questionRevision:item.questionRevision,
      marksHalf:item.marksHalf,kind:item.kind,...(item.partPath?{partPath:[...item.partPath]}:{}),...(item.kind==="objective"?{options:[...item.options]}:{})}))};
}

const terminalSubmission = new Set(["submitted","expired","evaluating","evaluated","result_released"]);
const athlete = new Set(["save","choices","submit"]);
const staffOnly = new Set(["cancel","invalidate","evaluate","finish-evaluation","release"]);
const payloadKey = input=>JSON.stringify(input,(_,value)=>value&&typeof value==="object"&&!Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);

export function applyTest(attempt,command,context) {
  // context is built by the server after authentication. None of its fields are client assertions.
  const {now,userId,deviceSession,staff=false,system=false,reauthenticated=false,manifest}=context;
  const type=command.type;
  if (!(system||(staff&&staffOnly.has(type))||attempt.userId===userId)) throw new Error("Attempt unavailable");
  if (staffOnly.has(type)&&!staff&&!system) throw new Error("Staff authority required");
  if (!integer(now)||now<attempt.lastEventAt||!command.requestKey) throw new Error("Invalid attempt command");
  const signature=payloadKey({type,item:command.itemKey??null,value:command.value??null,group:command.groupId??null,
    expectedItemRevision:command.expectedItemRevision??null});
  if (Object.hasOwn(attempt.receipts,command.requestKey)) {
    if (attempt.receipts[command.requestKey]!==signature) throw new Error("Test request key conflict");
    return {attempt,effects:[],replayed:true};
  }
  if ((type==="submit"||type==="expire")&&terminalSubmission.has(attempt.state)) return {attempt,effects:[],replayed:true};
  const afterDeadline=attempt.state==="in_progress"&&now>=attempt.deadline;
  if (type==="expire"&&!afterDeadline) throw new Error("Deadline has not expired");
  if (!afterDeadline&&command.expectedRevision!==attempt.revision) throw new Error("Stale attempt revision");
  const transition=afterDeadline&&transitions.in_progress.has(type)?"expire":type;
  if (!transitions[attempt.state]?.has(transition)) throw new Error("Invalid test transition");
  const next=structuredClone(attempt), effects=[];
  if (athlete.has(transition)&&(deviceSession!==attempt.deviceSession||command.deviceGeneration!==attempt.deviceGeneration)) {
    throw new Error("Device lease lost");
  }
  switch(transition) {
    case "ready": next.state="ready"; break;
    case "start": {
      if (attempt.userId!==userId||!deviceSession||manifest?.frozen!==true||manifest.id!==attempt.publication.id
        ||manifest?.revision!==attempt.publication.revision) throw new Error("Frozen published manifest required");
      validateManifest(manifest);
      const {template}=manifest;
      if (attempt.attemptOrdinal>template.retakes.maxAttempts
        ||(attempt.previousClosedAt!==null&&now-attempt.previousClosedAt<template.retakes.cooldownMs)) throw new Error("Retake policy prevents start");
      if (template.window&&(now<template.window.opensAt||now>=template.window.closesAt)) throw new Error("Test is outside its examination window");
      const limit=now+template.durationMinutes*60_000;
      next.state="in_progress";
      next.startedAt=now;
      next.deadline=Math.min(limit,template.window?.closesAt??limit);
      if (!integer(next.deadline,now+1)) throw new Error("Invalid deadline");
      next.deviceSession=deviceSession;
      next.deviceGeneration=1;
      next.manifest=structuredClone(manifest);
      effects.push({kind:"schedule-expiry",attemptId:next.id,deadline:next.deadline});
      break;
    }
    case "save": {
      const item=attempt.manifest.items.find(i=>i.key===command.itemKey);
      if (!item) throw new Error("Item is outside the frozen paper");
      const prior=Object.hasOwn(attempt.responses,item.key)?attempt.responses[item.key].revision:0;
      if (command.expectedItemRevision!==prior) throw new Error("Stale response revision");
      Object.defineProperty(next.responses,item.key,{value:{revision:prior+1,value:inspectResponse(item,command.value)},
        enumerable:true,configurable:true,writable:true});
      effects.push({kind:"save-response",itemKey:item.key,revision:prior+1});
      break;
    }
    case "choices": {
      const proposed={...next.selections,[command.groupId]:command.value};
      selectedItems(attempt.manifest,proposed);
      next.selections=proposed;
      break;
    }
    case "takeover":
      if (attempt.userId!==userId||!reauthenticated||!deviceSession) throw new Error("Verified device takeover required");
      next.deviceSession=deviceSession;
      next.deviceGeneration++;
      break;
    case "submit":
    case "expire":
      next.state=transition==="submit"?"submitted":"expired";
      next.submittedAt=transition==="submit"?now:attempt.deadline;
      effects.push({kind:"enqueue-evaluation",attemptId:next.id});
      break;
    case "evaluate": next.state="evaluating"; break;
    case "finish-evaluation":
      next.result=scoreFrozenPaper(attempt.manifest,{responses:attempt.responses,selections:attempt.selections,grading:context.grading??{}});
      next.state="evaluated";
      effects.push({kind:"upsert-draft-result",attemptId:next.id,result:next.result});
      break;
    case "release": {
      const policy=attempt.manifest.template.release;
      if ((policy.mode==="manual"&&!staff)||(policy.mode==="scheduled"&&now<policy.resultAt)) throw new Error("Result release policy prevents release");
      next.state="result_released";
      effects.push({kind:"release-result",attemptId:next.id});
      break;
    }
    default:
      if (!context.reason?.trim()) throw new Error("Exceptional state requires an audit reason");
      next.state=transition==="cancel"?"cancelled":"invalidated";
      effects.push({kind:"audit-exception",attemptId:next.id,state:next.state,reason:context.reason});
  }
  next.revision++;
  next.lastEventAt=now;
  Object.defineProperty(next.receipts,command.requestKey,{value:signature,enumerable:true,configurable:true,writable:true});
  return {attempt:next,effects,replayed:false};
}

import { integer } from "./templates.mjs";

const status = {
  active: new Set(["navigate","skip","response","reveal","hint","self-assess","bookmark","note","pause","complete","abandon"]),
  paused: new Set(["resume","bookmark","note","complete","abandon"]),
  completed: new Set(),
  abandoned: new Set(),
};

export function choosePracticeItems(candidates,{limit=20,strategy="filtered",allowRepeatInSession=false}={}) {
  if (!integer(limit,1)||limit>100||!["filtered","personalised"].includes(strategy)) throw new Error("Invalid selection contract");
  const eligible=candidates.filter(candidate=>candidate.status==="applicable"&&candidate.id&&integer(candidate.revision,1));
  const ordered=strategy==="personalised"?[...eligible].sort((a,b)=>
    Number(Boolean(b.due))-Number(Boolean(a.due)) || (a.mastery??0)-(b.mastery??0) || String(a.id).localeCompare(String(b.id))):eligible;
  const seen=new Set(), items=[];
  for(const candidate of ordered) {
    if (!allowRepeatInSession&&seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    items.push({key:`practice-${items.length+1}`,questionId:candidate.id,revision:candidate.revision,
      kind:candidate.format==="mcq"||candidate.format==="case-mcq"||candidate.format==="true-false"?"objective":"descriptive",
      reason:strategy==="filtered"?"requested-filters":candidate.due?"due-for-revision":"mastery-order"});
    if (items.length===limit) break;
  }
  return items;
}

export function beginPractice({id,userId,items,seconds=null,requireAttemptBeforeReveal=false,now}) {
  if (!id||!userId||!Array.isArray(items)||!items.length||items.length>100||!integer(now)
    ||(seconds!==null&&!integer(seconds,1))||new Set(items.map(item=>item.key)).size!==items.length
    ||items.some(item=>!item.key||!item.questionId||!integer(item.revision,1)||!["objective","descriptive"].includes(item.kind))) {
    throw new Error("Invalid practice session");
  }
  return {id,userId,items:structuredClone(items),state:"active",revision:0,cursor:0,seconds,elapsedMs:0,
    runningSince:now,lastEventAt:now,requireAttemptBeforeReveal,progress:{},receipts:{}};
}

export function practiceTime(session,serverNow) {
  const elapsedMs=session.elapsedMs+(session.runningSince===null?0:Math.max(0,serverNow-session.runningSince));
  return {elapsedMs,remainingMs:session.seconds===null?null:Math.max(0,session.seconds*1000-elapsedMs)};
}

export function applyPractice(session,command,context) {
  const {userId,now,activeStrictTest}=context;
  if (session.userId!==userId) throw new Error("Practice session unavailable");
  if (!integer(now)||now<session.lastEventAt||!command.requestKey) throw new Error("Invalid practice command");
  const signature=JSON.stringify([command.type,command.itemKey??null,command.direction??null,command.value??null]);
  if (Object.hasOwn(session.receipts,command.requestKey)) {
    const prior=session.receipts[command.requestKey];
    if (prior!==signature) throw new Error("Practice request key conflict");
    return {session,effects:[],replayed:true};
  }
  if (command.expectedRevision!==session.revision) throw new Error("Stale practice session");
  if (!status[session.state]?.has(command.type)) throw new Error("Invalid practice transition");
  if (activeStrictTest!==false&&["hint","reveal","self-assess"].includes(command.type)) throw new Error("Practice disclosure locked during strict test");
  const next=structuredClone(session), effects=[];
  const item=next.items.find(candidate=>candidate.key===(command.itemKey??next.items[next.cursor].key));
  if (!item) throw new Error("Item is outside the session");
  const event=Object.hasOwn(next.progress,item.key)?next.progress[item.key]:{responses:0,revealed:false,hints:0,skipped:false};
  switch(command.type) {
    case "navigate": {
      const index=command.direction==="next"?next.cursor+1:command.direction==="previous"?next.cursor-1
        :command.direction==="direct"?next.items.indexOf(item):-1;
      if (index<0||index>=next.items.length) throw new Error("Navigation out of range");
      next.cursor=index;
      break;
    }
    case "skip":
      event.skipped=true;
      next.cursor=Math.min(next.items.length-1,next.items.indexOf(item)+1);
      break;
    case "response":
      if (typeof command.value!=="string"||!command.value.trim()||command.value.length>20_000) throw new Error("Non-empty response required");
      event.responses++;
      if (!event.revealed) event.preRevealResponses=(event.preRevealResponses??0)+1;
      event.skipped=false;
      effects.push({kind:"response",itemKey:item.key,value:command.value,afterReveal:event.revealed});
      if (item.kind==="objective"&&activeStrictTest===false) effects.push({kind:"feedback",itemKey:item.key,policy:"correctness-only"});
      break;
    case "reveal":
      if (next.requireAttemptBeforeReveal&&!event.responses) throw new Error("Try the question before revealing");
      if (!event.revealed) effects.push({kind:"reveal",itemKey:item.key});
      event.revealed=true;
      break;
    case "hint":
      event.hints++;
      effects.push({kind:"hint",itemKey:item.key,ordinal:event.hints});
      break;
    case "self-assess":
      if (item.kind!=="descriptive"||!event.revealed||!event.responses||!integer(command.value)||command.value>100) {
        throw new Error("Self-assessment requires a submitted descriptive response, reveal, and 0–100 rating");
      }
      effects.push({kind:"self-assessment",itemKey:item.key,percent:command.value});
      break;
    case "bookmark":
      if (typeof command.value!=="boolean") throw new Error("Bookmark state required");
      effects.push({kind:"bookmark",questionId:item.questionId,active:command.value});
      break;
    case "note":
      if (typeof command.value!=="string"||command.value.length>20_000) throw new Error("Invalid private note");
      effects.push({kind:"note",questionId:item.questionId,body:command.value});
      break;
    default:
      if (command.type==="resume") {
        next.state="active";
        next.runningSince=now;
      } else {
        next.elapsedMs=practiceTime(session,now).elapsedMs;
        next.runningSince=null;
        next.state={pause:"paused",complete:"completed",abandon:"abandoned"}[command.type];
      }
  }
  Object.defineProperty(next.progress,item.key,{value:event,enumerable:true,configurable:true,writable:true});
  Object.defineProperty(next.receipts,command.requestKey,{value:signature,enumerable:true,configurable:true,writable:true});
  next.revision++;
  next.lastEventAt=now;
  return {session:next,effects,replayed:false};
}

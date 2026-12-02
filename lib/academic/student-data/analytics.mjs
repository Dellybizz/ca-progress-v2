export const EVENT_TYPES=Object.freeze(["view","selection","submission","reveal","hint","skip","bookmark","note","confidence",
  "practice_started","practice_completed","test_started","test_submitted","evaluation","revision_completed","time_sample"]);
const day=86_400_000;
const accuracy=(numerator,denominator)=>denominator?numerator/denominator:null;
const ordering=(a,b)=>a.occurred_ms-b.occurred_ms||a.sequence-b.sequence;
const versionKey=event=>JSON.stringify([event.question_id,event.question_revision]);
const sessionKey=event=>JSON.stringify([event.mode,event.session_id,event.item_key]);

export function practiceStreak(events, now, timezone) {
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    return null;
  }
  const localDay = value => {
    const parts = Object.fromEntries(formatter.formatToParts(value).map(part => [part.type, part.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  };
  const active = new Set(events.filter(event => event.mode === "practice" && event.kind === "submission" && event.occurred_ms <= now)
    .map(event => localDay(event.occurred_ms)));
  let cursor = localDay(now);
  if (!active.has(cursor)) cursor -= day;
  let streak = 0;
  while (active.has(cursor)) {
    streak++;
    cursor -= day;
  }
  return streak;
}

export function validateRevisionRule(rule) {
  const values=rule.intervalDays;
  if (!Array.isArray(values)||!values.length||values.length>12||values.some((n,i)=>!Number.isInteger(n)||n<1||n>365||(i&&n<=values[i-1]))
    ||!Number.isInteger(rule.masteredAfter)||rule.masteredAfter<1||rule.masteredAfter>values.length) throw new Error("Invalid revision intervals");
  return rule;
}

export function aggregateActivity(input, {now,rule,currentPins={},currentOnly=false,includeAttempts=false}) {
  validateRevisionRule(rule);
  const events=[...input].sort(ordering).filter(e=>!currentOnly||!e.question_id||currentPins[e.question_id]===e.question_revision);
  const evaluations=new Map(events.filter(e=>e.kind==="evaluation").map(e=>[e.submission_event_id,e.details]));
  const revealed=new Set(), hinted=new Set(), first=new Set(), progress=new Map(), attempts=[];
  const time={practice:{activeMs:0,idleMs:0},test:{activeMs:0,idleMs:0}};
  let timeEnd=0;
  for(const event of events) {
    const session=sessionKey(event);
    if (event.kind==="time_sample") {
      const end=event.occurred_ms;
      const start=end-event.details.activeMs-event.details.idleMs;
      // Deterministic policy for overlapping samples. Retain the earliest accepted non-overlapping interval.
      if (start>=timeEnd) {
        time[event.mode].activeMs+=event.details.activeMs;
        time[event.mode].idleMs+=event.details.idleMs;
        timeEnd=end;
      }
    }
    if (!event.question_id) continue;
    const key=versionKey(event);
    if (!progress.has(key)) progress.set(key,{questionId:event.question_id,revision:event.question_revision,
      lastAttemptAt:null,lastOutcome:null,lastEvaluation:null,confidence:null,revealed:false,bookmarked:false,consecutiveCorrect:0,
      dueAt:null,intervalDays:null,history:[],attempts:0});
    const entry=progress.get(key);
    if (event.kind==="bookmark") entry.bookmarked=event.details.active;
    if (event.kind==="confidence") entry.confidence=event.details.rating;
    if (event.kind==="reveal") {revealed.add(session);entry.revealed=true;}
    if (event.kind==="hint") hinted.add(session);
    if (event.kind==="revision_completed") {
      entry.history.push({kind:"revision_completed",at:event.occurred_ms});
      if (entry.intervalDays!==null) entry.dueAt=event.occurred_ms+entry.intervalDays*day;
    }
    if (event.kind!=="submission") continue;
    const group=JSON.stringify([event.mode,event.question_id,event.question_revision]);
    const isFirst=!first.has(group);
    first.add(group);
    const evaluation=evaluations.get(event.event_id);
    // Canonical Practice submissions carry the persisted response/reveal ordering.
    const assisted=event.mode==="practice"&&((event.details.afterReveal??revealed.has(session))||hinted.has(session));
    attempts.push({event,evaluation,isFirst,assisted});
    entry.attempts++;
    entry.lastAttemptAt=event.occurred_ms;
    // Keep reliability and scheduling separate from self-assessment or assisted practice.
    if (!evaluation) continue;
    entry.lastOutcome=evaluation.outcome;
    entry.lastEvaluation={method:evaluation.method,confidence:evaluation.confidence,
      awardedHalf:evaluation.awardedHalf,possibleHalf:evaluation.possibleHalf};
    if (assisted||evaluation.method==="self_assessed"||evaluation.confidence!=="verified") continue;
    entry.consecutiveCorrect=evaluation.outcome==="correct"?entry.consecutiveCorrect+1:0;
    entry.intervalDays=rule.intervalDays[Math.max(0,Math.min(rule.intervalDays.length-1,entry.consecutiveCorrect-1))];
    entry.dueAt=event.occurred_ms+entry.intervalDays*day;
    entry.history.push({kind:"evaluated",eventId:event.event_id,at:event.occurred_ms,outcome:evaluation.outcome,intervalDays:entry.intervalDays,dueAt:entry.dueAt});
  }
  for(const entry of progress.values()) {
    entry.status=!entry.attempts?"unattempted":entry.dueAt!==null&&entry.dueAt<=now?"needs_revision"
      :entry.consecutiveCorrect>=rule.masteredAfter?"mastered"
      :entry.lastOutcome==="correct"?"attempted_correctly":entry.lastOutcome==="incorrect"?"attempted_incorrectly":"pending_evaluation";
  }
  const modeSummary=mode=>{
    const all=attempts.filter(a=>a.event.mode===mode);
    const evaluated=all.filter(a=>a.evaluation);
    const verifiedMcq=evaluated.filter(a=>a.event.details.format==="objective"&&a.evaluation.method!=="self_assessed"&&a.evaluation.confidence==="verified");
    const mcq=verifiedMcq.filter(a=>!a.assisted);
    const rate=list=>accuracy(list.filter(a=>a.evaluation.outcome==="correct").length,list.length);
    const marks=format=>evaluated.filter(a=>a.event.details.format===format).reduce((sum,{evaluation:e})=>({
      awardedHalf:sum.awardedHalf+(e.awardedHalf??0),possibleHalf:sum.possibleHalf+(e.possibleHalf??0),
      evaluated:sum.evaluated+1,
    }),{awardedHalf:0,possibleHalf:0,evaluated:0});
    return {uniqueQuestionsAttempted:new Set(all.map(a=>a.event.question_id)).size,totalAttempts:all.length,evaluated:evaluated.length,
      unevaluated:all.length-evaluated.length,assisted:all.filter(a=>a.assisted).length,mcqAccuracy:rate(mcq),allEvaluatedMcqAccuracy:rate(verifiedMcq),
      firstAttemptAccuracy:rate(mcq.filter(a=>a.isFirst)),repeatedAttemptAccuracy:rate(mcq.filter(a=>!a.isFirst)),
      objective:marks("objective"),descriptive:marks("descriptive"),...time[mode]};
  };
  return {practice:modeSummary("practice"),test:modeSummary("test"),questions:[...progress.values()],
    ...(includeAttempts?{attempts}:{}),
    uniqueQuestionsAttempted:new Set(attempts.map(a=>a.event.question_id)).size,totalAttempts:attempts.length};
}

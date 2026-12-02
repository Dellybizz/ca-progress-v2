import { EVENT_TYPES,aggregateActivity,practiceStreak,validateRevisionRule } from "./analytics.mjs";

const lifecycle=new Set(["practice_started","practice_completed","test_started","test_submitted"]);
const practiceOnly=new Set(["reveal","hint","revision_completed"]);
const methods=["objective_key","reviewed_rubric","self_assessed","ai_assisted"];
const reliability=["verified","provisional"];
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const key=value=>{
  if(typeof value!=="string"||!value.trim()||value.length>160) throw new Error("Valid event reference required");
  return value;
};
const owner=actor=>{
  if (!actor?.id) throw new Error("Student activity access denied");
  return actor.id;
};
const capable=(actor,name)=>{
  if (!actor?.serviceCapabilities?.includes(name)) throw new Error("Trusted activity writer required");
};

export function createStudentAnalytics({db,now=Date.now}) {
  const query=(sql,...params)=>db.prepare(sql).bind(...params);
  const row=(sql,...params)=>query(sql,...params).first();
  const list=async(sql,...params)=>(await query(sql,...params).all()).results;

  async function locate(user,input) {
    const {mode,kind,sessionId,itemKey}=input;
    if (!["practice","test"].includes(mode)||!EVENT_TYPES.includes(kind)) throw new Error("Invalid mode or event");
    if ((kind.startsWith("practice_")&&mode!=="practice")||(kind.startsWith("test_")&&mode!=="test")
      ||(practiceOnly.has(kind)&&mode!=="practice")) throw new Error("Event is unavailable in this mode");
    const session=mode==="practice"
      ?await row("SELECT id,state FROM cp_practice_sessions WHERE id=? AND user_id=?",sessionId,user)
      :await row(`SELECT a.id,a.submitted_at FROM centre_attempts a JOIN cp_test_papers p ON p.test_id=a.test_id AND p.state='frozen'
        WHERE a.id=? AND a.user_id=?`,sessionId,user);
    if(!session) throw new Error("Owned session unavailable");
    if(kind==="practice_completed"&&session.state!=="completed"||kind==="test_submitted"&&session.submitted_at===null) {
      throw new Error("Session event requires an accepted transition");
    }
    if (lifecycle.has(kind)||kind==="time_sample") return {session,question_id:null,question_revision:null,format:null};
    const pin=mode==="practice"
      ?await row(`SELECT i.question_id,i.question_revision,b.format FROM cp_practice_session_items i JOIN cp_question_bank_versions b
        ON (b.question_id,b.revision)=(i.question_id,i.question_revision) WHERE i.id=? AND i.session_id=? AND i.user_id=?`,itemKey,sessionId,user)
      :await row(`SELECT i.question_id,i.question_revision,b.format FROM centre_attempts a JOIN cp_test_paper_items i ON i.test_id=a.test_id
        JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(i.question_id,i.question_revision)
        WHERE a.id=? AND a.user_id=? AND i.item_key=?`,sessionId,user,itemKey);
    if(!pin) throw new Error("Owned question item unavailable");
    return {session,...pin,format:["mcq","case-mcq","true-false"].includes(pin.format)?"objective":"descriptive"};
  }

  async function record(actor,input) {
    const user=owner(actor), {kind,mode}=input;
    const sessionId=key(input.sessionId);
    const noItem=lifecycle.has(kind)||kind==="time_sample";
    const itemKey=noItem?null:key(input.itemKey);
    const requestKey=key(input.requestKey);
    const pin=await locate(user,{...input,sessionId,itemKey});
    let details={},semantic=null,submissionId=null,occurred=now();
    if (!int(occurred,0,Number.MAX_SAFE_INTEGER)) throw new Error("Invalid server clock");
    if (lifecycle.has(kind)) semantic=JSON.stringify([kind,sessionId]);
    if (kind==="view" && mode==="practice") semantic=JSON.stringify([kind,sessionId,itemKey]);
    if (kind==="revision_completed"&&input.referenceId) semantic=JSON.stringify([kind,pin.question_id,pin.question_revision,key(input.referenceId)]);
    switch(kind) {
      case "submission": {
        if (mode==="test"&&pin.session.submitted_at===null) throw new Error("Test response must be submitted");
        const source=mode==="practice"
          ?await row(`SELECT id,response_json,created_at FROM cp_question_attempts WHERE id=? AND item_id=? AND user_id=? AND kind='response'`,
            key(input.referenceId),itemKey,user)
          :await row("SELECT item_key AS id,response_json FROM cp_test_responses WHERE attempt_id=? AND item_key=? AND user_id=?",
            sessionId,itemKey,user);
        if (!source) throw new Error("Accepted response is required");
        const hasResponse=value=>typeof value==="string"?Boolean(value.trim())
          :Array.isArray(value)?value.some(hasResponse):value!==null&&typeof value==="object"?Object.values(value).some(hasResponse):false;
        if (!hasResponse(JSON.parse(source.response_json))) throw new Error("Empty responses do not count as attempts");
        occurred=mode==="test"?pin.session.submitted_at:Date.parse(source.created_at.replace(" ","T")+"Z");
        const prior=mode==="practice"&&await row(`SELECT 1 FROM cp_question_attempts reveal JOIN cp_question_attempts response ON response.id=?
          WHERE reveal.item_id=? AND reveal.user_id=? AND reveal.kind='reveal' AND reveal.rowid<response.rowid LIMIT 1`,source.id,itemKey,user);
        semantic=JSON.stringify(["submission",mode,sessionId,source.id]);
        details={format:pin.format,afterReveal:Boolean(prior)};
        break;
      }
      case "evaluation": {
        submissionId=key(input.submissionEventId);
        const submission=await row(`SELECT e.* FROM cp_student_activity e LEFT JOIN cp_student_activity_voids v
          ON (v.event_id,v.user_id)=(e.event_id,e.user_id)
          WHERE e.event_id=? AND e.user_id=? AND e.kind='submission' AND v.event_id IS NULL`,submissionId,user);
        if (!submission||submission.mode!==mode||submission.session_id!==sessionId||submission.item_key!==itemKey) {
          throw new Error("Evaluation must reference an owned submission");
        }
        const {method,confidence,outcome,awardedHalf,possibleHalf}=input;
        if (method==="self_assessed") {
          if (mode!=="practice"||pin.format!=="descriptive"||confidence!=="provisional") throw new Error("Invalid self-assessment");
        } else capable(actor,"analytics.evaluate");
        if (!methods.includes(method)||!reliability.includes(confidence)||!["correct","incorrect","partial"].includes(outcome)
          ||!int(possibleHalf,1,400)||!int(awardedHalf,mode==="test"?-400:0,possibleHalf)
          ||method==="ai_assisted"&&confidence!=="provisional"
          ||method==="objective_key"&&(pin.format!=="objective"||outcome==="partial")
          ||(outcome==="correct")!==(awardedHalf===possibleHalf)
          ||outcome==="partial"&&awardedHalf<=0) throw new Error("Invalid evaluation");
        const corrected=input.correctionOf??null;
        if (corrected) {
          capable(actor,"analytics.evaluate");
          const target=await row(`SELECT e.event_id FROM cp_student_activity e JOIN cp_student_activity_voids v USING(event_id,user_id)
            WHERE e.event_id=? AND e.user_id=? AND e.kind='evaluation' AND e.submission_event_id=?`,key(corrected),user,submissionId);
          if(!target) throw new Error("Voided evaluation required for correction");
        }
        semantic=JSON.stringify(["evaluation",submissionId,corrected]);
        details={method,confidence,outcome,awardedHalf,possibleHalf,...(corrected?{correctionOf:corrected}:{})};
        break;
      }
      case "reveal": {
        const revealed=await row("SELECT id FROM cp_question_attempts WHERE id=? AND item_id=? AND user_id=? AND kind='reveal'",
          key(input.referenceId),itemKey,user);
        if(!revealed) throw new Error("Accepted reveal required");
        semantic=JSON.stringify(["reveal",revealed.id]);
        break;
      }
      case "bookmark": {
        if(typeof input.active!=="boolean") throw new Error("Bookmark state required");
        const current=await row("SELECT 1 FROM cp_question_bookmarks WHERE user_id=? AND question_id=?",user,pin.question_id);
        if(Boolean(current)!==input.active) throw new Error("Bookmark event must match persisted state");
        details={active:input.active};
        break;
      }
      case "note": {
        const noteId=key(input.referenceId);
        if(!await row("SELECT 1 FROM cp_question_note_links WHERE note_id=? AND user_id=? AND question_id=?",noteId,user,pin.question_id)) {
          throw new Error("Owned note required");
        }
        semantic=JSON.stringify(["note",noteId,pin.question_id]);
        break;
      }
      case "confidence":
        if(!int(input.rating,1,5)) throw new Error("Confidence must be from 1 to 5");
        details={rating:input.rating}; break;
      case "time_sample":
        capable(actor,"analytics.clock");
        if(!int(input.activeMs,0,300_000)||!int(input.idleMs,0,300_000)||input.activeMs+input.idleMs<1||input.activeMs+input.idleMs>300_000) {
          throw new Error("Invalid bounded time sample");
        }
        semantic=JSON.stringify(["time_sample",mode,sessionId,key(input.referenceId)]);
        details={activeMs:input.activeMs,idleMs:input.idleMs}; break;
    }
    if (!int(occurred,0,Number.MAX_SAFE_INTEGER)) throw new Error("Invalid accepted event timestamp");
    const payload=JSON.stringify(details);
    const found=await row(`INSERT INTO cp_student_activity(event_id,user_id,request_key,semantic_key,kind,mode,session_id,item_key,
      question_id,question_revision,submission_event_id,occurred_ms,details_json)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING *`,
    crypto.randomUUID(),user,requestKey,semantic,kind,mode,sessionId,itemKey,pin.question_id,pin.question_revision,submissionId,occurred,payload);
    if(found) return {eventId:found.event_id,replayed:false};
    const matches=await list(`SELECT * FROM cp_student_activity WHERE user_id=? AND (request_key=? OR semantic_key=?)`,user,requestKey,semantic);
    if(matches.length!==1||matches.some(e=>e.semantic_key!==semantic||e.kind!==kind||e.mode!==mode||e.session_id!==sessionId
      ||e.item_key!==itemKey||e.submission_event_id!==submissionId||e.details_json!==payload)) throw new Error("Activity identity conflict");
    return {eventId:matches[0].event_id,replayed:true};
  }

  const activeEvents = `SELECT e.* FROM cp_student_activity e
    LEFT JOIN cp_student_activity_voids v ON (v.event_id,v.user_id)=(e.event_id,e.user_id)
    WHERE e.user_id=? AND v.event_id IS NULL`;

  async function refreshRevisionSchedule(actor,ruleRevision=1) {
    const user=owner(actor);
    const rule=await row("SELECT settings FROM cp_student_revision_rules WHERE revision=?",ruleRevision);
    if(!rule) throw new Error("Revision rule unavailable");
    const events=await list(activeEvents+" ORDER BY e.sequence",user);
    const fingerprint=[events.length,events.at(-1)?.sequence??0,events.reduce((sum,event)=>sum+event.sequence,0)];
    const values=aggregateActivity(events.map(e=>({...e,details:JSON.parse(e.details_json)})),{now:now(),rule:JSON.parse(rule.settings)}).questions
      .filter(item=>item.dueAt!==null);
    const guard=`EXISTS(SELECT count(*) FROM (${activeEvents}) current
      HAVING count(*)=? AND coalesce(max(sequence),0)=? AND coalesce(sum(sequence),0)=?)`;
    await db.batch([
      query(`DELETE FROM cp_student_revision_schedule WHERE user_id=? AND rule_revision=? AND ${guard}`,
        user,ruleRevision,user,...fingerprint),
      query(`INSERT INTO cp_student_revision_schedule(user_id,question_id,question_revision,rule_revision,due_at_ms,interval_days,snapshot_json,updated_ms)
        SELECT ?,json_extract(value,'$.questionId'),json_extract(value,'$.revision'),?,json_extract(value,'$.dueAt'),
          json_extract(value,'$.intervalDays'),value,? FROM json_each(?) WHERE ${guard}
        ON CONFLICT(user_id,question_id,question_revision,rule_revision) DO UPDATE SET due_at_ms=excluded.due_at_ms,
          interval_days=excluded.interval_days,snapshot_json=excluded.snapshot_json,updated_ms=excluded.updated_ms`,
      user,ruleRevision,now(),JSON.stringify(values),user,...fingerprint),
    ]);
    return list("SELECT question_id,question_revision,due_at_ms,interval_days FROM cp_student_revision_schedule WHERE user_id=? AND rule_revision=? ORDER BY due_at_ms",
      user,ruleRevision);
  }

  async function readActivity(actor,{ruleRevision=1,currentPins=null,mode=null,timezone="Asia/Kolkata",includePracticeEvidence=false}={}) {
    const user=owner(actor);
    const rule=await row("SELECT settings FROM cp_student_revision_rules WHERE revision=?",ruleRevision);
    if(!rule) throw new Error("Revision rule unavailable");
    const events=mode==="practice"
      ?await list(activeEvents+" AND e.mode='practice' ORDER BY e.sequence",user)
      :await list(activeEvents+" ORDER BY e.sequence",user);
    const results=mode==="practice"?[]:await list(`SELECT attempt_id AS attemptId,awarded_half AS awardedHalf,available_half AS availableHalf,
      released_at_ms AS releasedAt FROM cp_test_results WHERE user_id=? AND state='released' ORDER BY released_at_ms,attempt_id`,user);
    const valid=events.map(event=>({...event,details:JSON.parse(event.details_json)}));
    const settings=JSON.parse(rule.settings);
    const includeAttempts=mode==="practice"&&includePracticeEvidence;
    const aggregates=aggregateActivity(valid,{now:now(),rule:settings,currentPins:currentPins??{},currentOnly:currentPins!==null,includeAttempts});
    return {...aggregates,ruleRevision,results,...(includeAttempts?{settings,events:valid}:{}),
      ...(mode==="practice"?{practiceStreak:practiceStreak(events,now(),timezone)}:{})};
  }

  async function due(actor,options) {
    const activity=await readActivity(actor,options);
    return activity.questions.filter(item=>item.status==="needs_revision").sort((a,b)=>a.dueAt-b.dueAt);
  }

  async function registerRevisionRule(actor,revision,settings) {
    capable(actor,"analytics.rules");
    if(!int(revision,2,1_000_000)) throw new Error("Invalid revision rule version");
    await query("INSERT INTO cp_student_revision_rules VALUES(?,?)",revision,JSON.stringify(validateRevisionRule(settings))).run();
  }

  async function voidEvent(actor,eventId,reason) {
    const user=owner(actor);
    if(!["student_request","incorrect_event","duplicate_import","privacy_request"].includes(reason)) throw new Error("Invalid correction reason");
    const [result]=await db.batch([
      query(`INSERT INTO cp_student_activity_voids(event_id,user_id,actor_id,reason_code,recorded_ms)
        SELECT event_id,user_id,?,?,? FROM cp_student_activity WHERE event_id=? AND user_id=?
        ON CONFLICT(user_id,event_id) DO NOTHING`,user,reason,now(),eventId,user),
      query(`DELETE FROM cp_student_revision_schedule WHERE user_id=? AND EXISTS(
        SELECT 1 FROM cp_student_activity_voids WHERE event_id=? AND user_id=?)`,user,eventId,user),
    ]);
    if(!result.meta.changes&&!await row("SELECT 1 FROM cp_student_activity_voids WHERE event_id=? AND user_id=?",eventId,user)) {
      throw new Error("Owned activity unavailable");
    }
  }

  async function deleteAnalytics(actor) {
    const user=owner(actor);
    await db.batch([
      query("DELETE FROM cp_student_revision_schedule WHERE user_id=?",user),
      query("DELETE FROM cp_student_activity WHERE user_id=?",user),
    ]);
  }

  return {record,readActivity,due,refreshRevisionSchedule,registerRevisionRule,voidEvent,deleteAnalytics};
}

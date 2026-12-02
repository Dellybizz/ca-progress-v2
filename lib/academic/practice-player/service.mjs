import { createQuestionBank } from "../question-bank/service.mjs";
import { createStudentAnalytics } from "../student-data/service.mjs";
import { noOpenStrictTestSql } from "../assessment/answer-embargo.mjs";
import { eligibilityCte } from "../applicability/service.mjs";
import { resolveAnswerReference } from "../answers/reference.mjs";

const mimeTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const token = value => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const flatten = parts => parts.flatMap(part => [part, ...flatten(part.children)]);
const ratings = ["fully_correct","mostly_correct","partially_correct","incorrect"];

export function gradeObjective(question, selections, answer) {
  if (!answer || answer.coverage === "partial") return null;
  const leaves = flatten(question.parts).filter(part => !part.children.length);
  if (!leaves.length || leaves.some(part => !part.options.length || part.choiceGroup || !part.marksHalf)) return null;
  const possibleHalf = leaves.reduce((sum, part) => sum + part.marksHalf, 0);
  const keys = new Map(answer.keys.map(({partKey,optionKey}) => [partKey,optionKey]));
  if (possibleHalf !== question.marksHalf || keys.size !== leaves.length
    || leaves.some(part => !selections[part.key] || !part.options.some(option => option.key === keys.get(part.key)))) return null;
  const awardedHalf = leaves.reduce((sum, part) => sum + (selections[part.key] === keys.get(part.key) ? part.marksHalf : 0), 0);
  return { possibleHalf, awardedHalf, outcome: awardedHalf === possibleHalf ? "correct" : "incorrect" };
}

export function createPracticePlayer({ db, now = Date.now }) {
  const bind = (sql, ...params) => db.prepare(sql).bind(...params);
  const first = (sql, ...params) => bind(sql, ...params).first();
  const all = async (sql,...params) => (await bind(sql,...params).all()).results ?? [];
  const bank = createQuestionBank({ db });
  const analytics = createStudentAnalytics({ db, now });
  const attachmentScope = `u.owner_user_id=? AND u.visibility='private'
    AND u.mime_type IN (SELECT value FROM json_each(?))
    AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w
      WHERE w.owner_user_id=u.owner_user_id AND w.entity_kind='upload' AND w.entity_id=u.id AND w.trashed_at IS NOT NULL)
    AND NOT EXISTS(SELECT 1 FROM resource_inspections x WHERE x.resource_id=u.id AND x.state='quarantined')`;

  async function read(owner, sessionId, ordinal = null) {
    if (!owner || !token(sessionId)) return null;
    const session = await first(`SELECT s.id,s.state,s.target_attempt_id AS targetAttemptId,p.current_ordinal AS currentOrdinal,p.timer_started_ms AS timerStartedMs,
      coalesce(p.elapsed_ms,0) AS elapsedMs FROM cp_practice_sessions s
      LEFT JOIN cp_practice_player_sessions p ON (p.session_id,p.user_id)=(s.id,s.user_id) WHERE s.id=? AND s.user_id=?`,sessionId,owner);
    if (!session) return null;
    const items = await all(`SELECT i.id,i.ordinal,i.question_id AS questionId,i.question_revision AS revision,i.source_occurrence_id AS occurrenceId,
      coalesce(p.selections_json,'{}') AS selections,p.self_reported AS done,p.skipped,p.note_id AS noteId,
      EXISTS(SELECT 1 FROM cp_question_attempts a WHERE (a.item_id,a.user_id)=(i.id,i.user_id) AND a.kind='response') AS submitted,
      EXISTS(SELECT 1 FROM cp_question_attempts a WHERE (a.item_id,a.user_id)=(i.id,i.user_id) AND a.kind='reveal') AS revealed
      FROM cp_practice_session_items i LEFT JOIN cp_practice_player_items p ON (p.item_id,p.user_id)=(i.id,i.user_id)
      WHERE i.session_id=? AND i.user_id=? ORDER BY i.ordinal`,sessionId,owner);
    const item = items.find(row=>row.ordinal===(ordinal ?? session.currentOrdinal)) ?? items[0];
    if (!item) return null;
    const [question,attachments,instructions] = await Promise.all([
      bank.getQuestion(item.questionId,item.revision),
      all(`SELECT u.id,u.title,u.mime_type AS mimeType FROM cp_practice_player_attachments a
        JOIN uploaded_resources u ON u.id=a.resource_id
        WHERE a.item_id=? AND a.user_id=? AND ${attachmentScope} ORDER BY a.ordinal,a.resource_id`,item.id,owner,owner,JSON.stringify(mimeTypes)),
      item.occurrenceId ? all(`WITH approved AS (
        SELECT h.approved_json FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
        JOIN cp_document_files f ON f.id=o.original_file_id JOIN cp_source_documents d ON d.id=f.document_id
        JOIN cp_ingestion_handoffs h ON h.file_id=f.id OR json_extract(h.approved_json,'$.sources.paper.derived_from_file_id')=f.id
        WHERE o.id=? AND o.verification_state='verified' AND d.rights_state='authorized'
        ORDER BY h.approved_at DESC,h.file_id LIMIT 1)
      SELECT json_extract(j.value,'$.text') AS text FROM approved a JOIN json_each(a.approved_json,'$.paper.instructions') j
      WHERE json_extract(j.value,'$.type') IN ('text','paragraph') AND json_type(j.value,'$.text')='text'
      ORDER BY CAST(j.key AS INTEGER) LIMIT 50`,item.occurrenceId) : [],
    ]);
    return { session, items:items.map(({ordinal,done,skipped,submitted,revealed})=>({ordinal,done,skipped,submitted,revealed})),
      item:{...item,selections:JSON.parse(item.selections)},question,attachments,instructions:instructions.map(line=>line.text) };
  }

  async function readSolution(owner, session, item, options = {}) {
    if (!await first(`SELECT 1 AS allowed WHERE ${noOpenStrictTestSql}`,owner)) return { status:"locked" };
    let answerId = options.answerId ?? null;
    if (session.targetAttemptId) {
      const eligibility = await first(`${eligibilityCte} SELECT status,answerId FROM eligibility WHERE id=? AND revision=?`,
        session.targetAttemptId,item.questionId,item.revision);
      if (["amendment_required","historical_only","outside_syllabus"].includes(eligibility?.status)) return { status:"outdated" };
      if (eligibility?.status!=="applicable" || !eligibility.answerId || (answerId && answerId!==eligibility.answerId)) return { status:"unavailable" };
      answerId=eligibility.answerId;
    }
    const answer=await bank.getPlayerAnswer({id:owner},item.id,{...options,answerId});
    return answer ? {answer} : {status:"unavailable"};
  }

  async function answerForPdf(owner, sessionId, ordinal, answerId) {
    if (!token(answerId) || !Number.isInteger(ordinal) || ordinal<1) return null;
    const model=await read(owner,sessionId,ordinal);
    if (!model?.question || model.item.ordinal!==ordinal) return null;
    return (await readSolution(owner,model.session,model.item,{answerId})).answer ?? null;
  }

  async function command(owner, sessionId, ordinal, input) {
    if (!token(input.requestKey) || !Number.isInteger(ordinal)||ordinal<1||ordinal>1000) throw new Error("Invalid practice request");
    const model=await read(owner,sessionId,ordinal);
    if (!model || model.item.ordinal!==ordinal) throw new Error("Practice question unavailable");
    const {session,item,question}=model;
    const actor={id:owner};
    const event=(kind,extra={},suffix="")=>analytics.record(actor,{
      mode:"practice",kind,sessionId,itemKey:item.id,requestKey:input.requestKey+suffix,...extra});
    const state=(sql,...params)=>bind(`UPDATE cp_practice_player_items SET ${sql} WHERE item_id=? AND user_id=?`, ...params,item.id,owner).run();
    if (input.action==="open") {
      if(session.state!=="active") return {};
      await bind(`INSERT INTO cp_practice_player_sessions(session_id,user_id,current_ordinal) VALUES (?,?,?)
        ON CONFLICT(session_id) DO UPDATE SET current_ordinal=excluded.current_ordinal`,sessionId,owner,ordinal).run();
      await event("practice_started",{},":start");
      await event("view");
      return {};
    }
    if(input.action==="reveal") {
      if(!question) throw new Error("Question unavailable");
      const id="player-reveal:"+item.id;
      const preflight=await readSolution(owner,session,item,{availability:true});
      if (!preflight.answer) return { solutionStatus:preflight.status };
      await bind(`INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind)
        SELECT ?,?,?,?,'reveal' WHERE ${noOpenStrictTestSql} ON CONFLICT(id) DO NOTHING`,id,item.id,owner,id,owner).run();
      const {answer,status}=await readSolution(owner,session,item);
      if(!answer) return { solutionStatus:status };
      await event("reveal",{referenceId:id});
      const [reference,assessment]=await Promise.all([resolveAnswerReference(db,answer),
        first(`SELECT a.rating,a.marks_half AS marksHalf,a.confidence FROM cp_practice_self_assessments a
          WHERE a.item_id=? AND a.user_id=? AND a.answer_id=?`,item.id,owner,answer.id)]);
      if (!await first(`SELECT 1 AS allowed WHERE ${noOpenStrictTestSql}`,owner)) return { solutionStatus:"locked" };
      const query=new URLSearchParams({playerSession:sessionId,ordinal:String(ordinal),answer:"1",answerId:answer.id,pdf:"1"});
      return { answer:{id:answer.id,blocks:answer.blocks,keys:answer.keys,rubric:answer.rubric,origin:answer.origin,
        version:answer.revision,coverage:answer.coverage,referenceOnly:answer.origin==="official-reference",
        reference:reference?{page:reference.page,documentVersion:reference.documentVersion,
          href:"/api/academic/question-bank?"+query}:null},assessment };
    }
    if(input.action==="assess") {
      const {answerId,rating=null,marksHalf=null,confidence=null,revisionRequested=false}=input;
      if (!question || !token(answerId) || !["active","completed"].includes(session.state) || typeof revisionRequested!=="boolean"
        || (rating!==null&&!ratings.includes(rating))
        || (marksHalf!==null&&(!Number.isInteger(marksHalf)||marksHalf<0||question.marksHalf===null||marksHalf>question.marksHalf))
        || (confidence!==null&&(!Number.isInteger(confidence)||confidence<1||confidence>5))) throw new Error("Invalid self-assessment");
      const solution=await readSolution(owner,session,item,{answerId});
      if(!solution.answer) throw new Error("A verified answer must be open before self-assessing");
      const writes=[bind(`INSERT INTO cp_practice_self_assessments(item_id,user_id,answer_id,rating,marks_half,confidence)
        VALUES (?,?,?,?,?,?) ON CONFLICT(item_id) DO UPDATE SET answer_id=excluded.answer_id,rating=excluded.rating,marks_half=excluded.marks_half,
        confidence=excluded.confidence WHERE cp_practice_self_assessments.user_id=excluded.user_id`,
      item.id,owner,answerId,rating,marksHalf,confidence)];
      if (revisionRequested) writes.push(bind(`INSERT INTO cp_question_revision_queue(user_id,question_id,due_at_ms,state)
        VALUES (?,?,?,'scheduled') ON CONFLICT(user_id,question_id) DO UPDATE SET due_at_ms=CASE
        WHEN state='scheduled' THEN min(due_at_ms,excluded.due_at_ms) ELSE excluded.due_at_ms END,state='scheduled'`,
      owner,item.questionId,now()));
      await db.batch(writes);
      return {assessment:{rating,marksHalf,confidence},revisionRequested};
    }
    if(!question || session.state!=="active") throw new Error("This Practice session is read-only");
    await db.batch([
      bind("INSERT OR IGNORE INTO cp_practice_player_sessions(session_id,user_id,current_ordinal) VALUES (?,?,?)",sessionId,owner,ordinal),
      bind("INSERT OR IGNORE INTO cp_practice_player_items(item_id,user_id) VALUES (?,?)",item.id,owner),
    ]);

    switch (input.action) {
      case "select": {
        const part=flatten(question.parts).find(value=>value.key===input.part);
        if(item.submitted || !part?.options.some(option=>option.key===input.option)) throw new Error("Invalid option");
        const changed=await first(`UPDATE cp_practice_player_items SET selections_json=json_patch(selections_json,?),skipped=0
          WHERE item_id=? AND user_id=? AND NOT EXISTS(SELECT 1 FROM cp_question_attempts WHERE item_id=? AND kind='response')
          RETURNING item_id`,JSON.stringify({[part.key]:input.option}),item.id,owner,item.id);
        if(!changed) throw new Error("This response was already submitted");
        await event("selection");
        break;
      }
      case "submit": {
        const objective=flatten(question.parts).filter(part=>part.options.length);
        if (!objective.length || objective.some(part=>!item.selections[part.key])) throw new Error("Select an option for every objective part");
        const id="player-response:"+item.id;
        await bind(`INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind,response_json)
          SELECT ?,?,?,?,'response',selections_json FROM cp_practice_player_items
          WHERE item_id=? AND user_id=? AND selections_json=?
          ON CONFLICT(id) DO NOTHING`,id,item.id,owner,id,item.id,owner,JSON.stringify(item.selections)).run();
        const saved=await first("SELECT response_json FROM cp_question_attempts WHERE id=? AND user_id=?",id,owner);
        if(!saved) throw new Error("Your selection changed. Review it and submit again.");
        await state("skipped=0");
        const submission=await event("submission",{referenceId:id},":submission");
        const {answer}=await readSolution(owner,session,item,{evaluation:true});
        const grade=gradeObjective(question,JSON.parse(saved.response_json),answer);
        if(grade) await analytics.record({id:owner,serviceCapabilities:["analytics.evaluate"]},{
          mode:"practice",kind:"evaluation",sessionId,itemKey:item.id,requestKey:input.requestKey+":evaluation",
          submissionEventId:submission.eventId,method:"objective_key",confidence:"verified",...grade});
        break;
      }
      case "done":
        await state("self_reported=1,skipped=0");
        break;
      case "skip":
        await state("skipped=1");
        await event("skip");
        break;
      case "bookmark":
        if(typeof input.active!=="boolean") throw new Error("Invalid bookmark");
        if(input.active) await bind("INSERT OR IGNORE INTO cp_question_bookmarks(user_id,question_id) VALUES (?,?)",owner,item.questionId).run();
        else await bind("DELETE FROM cp_question_bookmarks WHERE user_id=? AND question_id=?",owner,item.questionId).run();
        await event("bookmark",{active:input.active});
        break;
      case "timer":
        if(typeof input.active!=="boolean") throw new Error("Invalid timer");
        await bind(`UPDATE cp_practice_player_sessions
          SET elapsed_ms=elapsed_ms+CASE WHEN ?=0 AND timer_started_ms IS NOT NULL THEN max(0,?-timer_started_ms) ELSE 0 END,
          timer_started_ms=CASE WHEN ?=1 THEN coalesce(timer_started_ms,?) ELSE NULL END WHERE session_id=? AND user_id=?`,
        Number(input.active),now(),Number(input.active),now(),sessionId,owner).run();
        break;
      case "finish":
        await db.batch([
          bind(`UPDATE cp_practice_player_sessions SET elapsed_ms=elapsed_ms+
            CASE WHEN timer_started_ms IS NULL THEN 0 ELSE max(0,?-timer_started_ms) END,timer_started_ms=NULL WHERE session_id=? AND user_id=?`,now(),sessionId,owner),
          bind("UPDATE cp_practice_sessions SET state='completed' WHERE id=? AND user_id=? AND state='active'",sessionId,owner),
        ]);
        await event("practice_completed");
        break;
      case "attach": {
        if(!token(input.resourceId)) throw new Error("Invalid attachment");
        const attached=await first(`INSERT INTO cp_practice_player_attachments(item_id,user_id,resource_id,ordinal)
          SELECT ?,?,u.id,coalesce((SELECT max(ordinal) FROM cp_practice_player_attachments WHERE item_id=?),0)+1
          FROM uploaded_resources u WHERE u.id=? AND ${attachmentScope}
          AND (SELECT count(*) FROM cp_practice_player_attachments WHERE item_id=?)<20
          ON CONFLICT(item_id,resource_id) DO UPDATE SET ordinal=ordinal RETURNING resource_id`,
        item.id,owner,item.id,input.resourceId,owner,JSON.stringify(mimeTypes),item.id);
        if(!attached) throw new Error("Attach an owned private image or PDF, up to 20 files");
        break;
      }
      case "detach":
        await bind("DELETE FROM cp_practice_player_attachments WHERE item_id=? AND user_id=? AND resource_id=?",item.id,owner,input.resourceId).run();
        break;
      case "reorder": {
        const order=input.resources;
        const ids=model.attachments.map(file=>file.id);
        if(!Array.isArray(order)||order.length!==ids.length||new Set(order).size!==ids.length||order.some(id=>!ids.includes(id))) throw new Error("Attachment order changed");
        await db.batch(order.map((id,index)=>bind("UPDATE cp_practice_player_attachments SET ordinal=? WHERE item_id=? AND user_id=? AND resource_id=?",index+1,item.id,owner,id)));
        break;
      }
      default: throw new Error("Unknown practice action");
    }
    return {};
  }
  return { read, command, answerForPdf };
}

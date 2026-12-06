import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminAuthorizationStatus, requireAdminCapability } from "@/lib/authorization/server";
import { hasAdminCapability } from "@/lib/authorization/capabilities.mjs";
import { academicIngestion } from "@/lib/academic/ingestion/runtime.mjs";
import { createDocumentRepository } from "@/lib/academic/repository/service.mjs";
import { createQuestionBank } from "@/lib/academic/question-bank/service.mjs";
import { createQuestionIntelligence } from "@/lib/academic/intelligence/service.mjs";
import { createApplicabilityService } from "@/lib/academic/applicability/service.mjs";
import { edgeExtractor } from "@/lib/academic/ingestion/edge-extractor.mjs";
import { preparedDocument } from "@/lib/academic/ingestion/prepared.mjs";
import { createAnswerWorkflow } from "@/lib/academic/answers/service.mjs";
import { createAnswerCoverage } from "@/lib/academic/answers/coverage.mjs";
import { boundedBytes } from "@/lib/resources/inspection";

const capabilities = ["academic.read", "academic.edit", "academic.publish"];
const response = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function context(permission) {
  const admin = await requireAdminCapability(permission);
  const actor = { id: admin.user.id, capabilities: capabilities.filter(capability => hasAdminCapability(admin.role, capability)) };
  const { env } = getCloudflareContext();
  const ingestion = academicIngestion(env);
  const repository = createDocumentRepository({ db: env.DB, bucket: env.USER_RESOURCES_R2 });
  return {
    actor, ingestion, repository, db:env.DB,
    answers: createAnswerWorkflow({db:env.DB,ingestion,repository}),
    coverage: createAnswerCoverage({db:env.DB}),
    bank: createQuestionBank({ db: env.DB }),
    intelligence: createQuestionIntelligence({ db: env.DB }),
    applicability: createApplicabilityService({ db: env.DB }),
  };
}

export async function GET(request) {
  try {
    const { actor, ingestion, repository, intelligence, applicability, answers, coverage, bank, db } = await context("academic.read");
    const params = new URL(request.url).searchParams;
    if (params.has("staged-sep2026")) {
      const {stagedFiles}=await import("@/lib/academic/question-bank/staged-replacement.mjs");
      return response({files:stagedFiles,canPublish:actor.capabilities.includes("academic.edit")&&actor.capabilities.includes("academic.publish")});
    }
    if (params.has("direct-upload-review")) {
      const state=params.get("state")??"draft";
      const search=(params.get("q")??"").trim();
      const offset=Number(params.get("offset")??0);
      if (!["all","draft","published","deleted","archived"].includes(state)||search.length>160||!Number.isSafeInteger(offset)||offset<0)
        return response({error:"Invalid upload filters."},400);
      const {results}=await db.prepare(`SELECT q.question_id AS id,q.revision,q.title,CASE WHEN a.question_id IS NOT NULL THEN 'archived' WHEN s.deleted_at IS NOT NULL THEN 'deleted' ELSE q.state END AS state,q.chapter,
        json_extract(s.source_json,'$.primary.attemptId') AS attempt,coalesce(s.created_at,q.created_at) AS uploaded
        FROM question_versions q LEFT JOIN cp_direct_question_submissions s USING(question_id,revision)
        LEFT JOIN cp_question_publication_archive a USING(question_id,revision)
        WHERE (q.state='published' OR s.question_id IS NOT NULL)
        AND (?1='all' OR (CASE WHEN a.question_id IS NOT NULL THEN 'archived' WHEN s.deleted_at IS NOT NULL THEN 'deleted' ELSE q.state END)=?1)
        AND (?2='' OR instr(lower(q.title),lower(?2))>0 OR instr(lower(q.question_id),lower(?2))>0)
        ORDER BY coalesce(s.created_at,q.created_at) DESC,q.question_id,q.revision DESC LIMIT 51 OFFSET ?3`).bind(state,search,offset).all();
      return response({records:results.slice(0,50),hasMore:results.length>50,canPublish:actor.capabilities.includes("academic.publish")&&actor.capabilities.includes("academic.edit")});
    }
    if (params.has("direct-upload-history")) {
      const {results}=await db.prepare("SELECT s.question_id AS id,s.revision,q.title,q.state,s.created_at AS uploaded FROM cp_direct_question_submissions s JOIN question_versions q ON q.question_id=s.question_id AND q.revision=s.revision ORDER BY s.created_at DESC,s.question_id,s.revision DESC LIMIT 100").all();
      return response({records:results});
    }
    if (params.has("direct-question-spec")) {
      const { default: schema } = await import("@/docs/academic-content/spec/direct-question-v1.json");
      return response(schema);
    }
    if (params.has("submission-spec")) return Response.redirect(new URL("/resource-preview/academic-submission-v1.json",request.url));
    if(params.has("submission-taxonomy")){
      const revision=params.get("submission-taxonomy");
      const result=await db.prepare(`SELECT m.node_id AS id,m.label,m.parent_id AS parentId,n.kind
        FROM cp_taxonomy_memberships m JOIN cp_taxonomy_nodes n ON n.id=m.node_id
        JOIN cp_taxonomy_revisions r ON r.id=m.revision_id AND r.state='published'
        WHERE m.revision_id=? ORDER BY m.parent_id,m.node_id`).bind(revision).all();
      return response({revision,nodes:result.results});
    }
    if(params.has("submission-questions")){
      const chapter=params.get("submission-questions");
      const after=params.get("after")??"";
      if(!chapter||chapter.length>160||after.length>100)return response({error:"Supply a valid chapter and cursor."},400);
      const {results}=await db.prepare(`SELECT q.question_id AS id,q.revision,q.title,b.format,b.chapter_node_id AS chapterId
        FROM cp_public_question_headers q JOIN cp_question_bank_versions b USING(question_id,revision)
        WHERE b.chapter_node_id=? AND q.question_id>? AND NOT EXISTS(
          SELECT 1 FROM cp_public_question_headers n WHERE n.question_id=q.question_id AND n.revision>q.revision)
        ORDER BY q.question_id LIMIT 51`).bind(chapter,after).all();
      const questions=results.slice(0,50);
      return response({questions,next:results.length>50?questions.at(-1).id:null});
    }
    const documentId = params.get("document");
    if(params.has("publication")&&documentId){
      const {academicPublication}=await import("@/lib/academic/publishing/service.mjs");
      return response({jobs:await academicPublication({db,repository,ingestion}).status(actor,documentId)});
    }
    if (params.has("answer-coverage")) {
      const [rows,[totals]] = await Promise.all([coverage.list(actor,params,true),coverage.list(actor,params,true,true)]);
      return response({rows,totals});
    }
    if (params.has("answer-queue")) return response({rows:await coverage.list(actor,params)});
    if (params.has("answer-matches")) return response(await answers.matches(actor,params.get("answer-matches")));
    if (params.has("question-review")) return response(await bank.getQuestionForReview(actor,params.get("question-review"),Number(params.get("revision"))));
    if (params.has("classification-reviews")) return response({ reviews: await intelligence.reviewQueue(actor) });
    if (params.has("amendment-reviews")) return response({ reviews: await applicability.queue(actor, { amendmentId: params.get("amendment-reviews") }) });
    if (params.has("score")) {
      const score = await intelligence.explain(actor, params.get("score"));
      return score ? response(score) : response({ error: "Score unavailable." }, 404);
    }
    const jobId = params.get("job");
    if (jobId && params.has("handoff")) {
      const handoff = await ingestion.approvedHandoff(actor,jobId);
      return handoff ? response(handoff) : response({ error: "Approved handoff unavailable." },404);
    }
    if (jobId && params.has("status")) {
      const job = await ingestion.status(actor,jobId);
      return job ? response(job) : response({ error: "Job unavailable." }, 404);
    }
    if (documentId && params.get("file") && params.has("boundaries")) {
      const { document } = await repository.metadata(actor,documentId);
      if (!document.identity_key.startsWith("prepared:")) return response({error:"Prepared document required."},400);
      const file = await repository.retrieve(actor,documentId,{fileId:params.get("file")});
      if (!file.body) return response({error:"PDF unavailable."},404);
      return response(await edgeExtractor.suggestBoundaries(await boundedBytes(file.body,12 * 1024 * 1024)));
    }
    if (documentId && params.has("file")) {
      const file = await repository.retrieve(actor, documentId, { fileId: params.get("file") });
      if (!file.body) return response(file);
      return new Response(file.body, { headers: {
        "Content-Type": file.contentType, "Content-Length": String(file.size),
        "Content-Disposition": "attachment", "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      } });
    }
    if (documentId) return response(await repository.metadata(actor, documentId));
    if (jobId) {
      const review = await ingestion.getReview(actor, jobId);
      return review ? response(review) : response({ error: "Review unavailable." }, 404);
    }
    return response({ reviews: await ingestion.listReviews(actor) });
  } catch (error) {
    return response({ error: "Academic records unavailable." }, adminAuthorizationStatus(error) ?? error.status ?? 400);
  }
}

export async function POST(request) {
  const origin = request.headers.get("origin");
  if ((origin && origin !== new URL(request.url).origin) || request.headers.get("sec-fetch-site") === "cross-site"
    || request.headers.get("x-ca-academic-editor") !== "1") return response({ error: "Invalid request." }, 403);
  try {
    const { actor, ingestion, repository, bank, intelligence, applicability, answers, coverage, db } = await context("academic.edit");
    if (!request.body) return response({ error: "Request body required." }, 400);
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.startsWith("multipart/form-data;")) {
      if (!actor.capabilities.includes("academic.publish")) return response({error:"Academic publishing permission required."},403);
      const payload = await boundedBytes(request.body, 12 * 1024 * 1024 + 710_000);
      const form = await new Response(payload,{headers:{"Content-Type":contentType}}).formData();
      const pdf = form.get("pdf");
      const sidecar = form.get("submission");
      if (!(pdf instanceof File) || !pdf.size || pdf.size > 12 * 1024 * 1024 ||
          !(sidecar instanceof File) || !sidecar.size || sidecar.size > 700_000) {
        return response({error:"Supply one PDF (up to 12 MiB) and one JSON submission (up to 700 KB)."},400);
      }
      const [{publishPreparedUpload},{academicPublication}] = await Promise.all([
        import("@/lib/academic/publishing/intake.mjs"),
        import("@/lib/academic/publishing/service.mjs"),
      ]);
      try {
        return response(await publishPreparedUpload({
          repository,publication:academicPublication({db,repository,ingestion}),inspect:bytes=>edgeExtractor.inspect(bytes),
        },actor,{filename:pdf.name,bytes:await pdf.arrayBuffer(),submission:JSON.parse(await sidecar.text())}));
      } catch (error) {
        return response({error:error.message.slice(0,240)},error.status??400);
      }
    }
    if (contentType === "application/pdf") {
      const documentId = new URL(request.url).searchParams.get("document");
      const filename = request.headers.get("x-ca-filename");
      if (!documentId || !filename) return response({ error: "Document and filename required." }, 400);
      const { document } = await repository.metadata(actor, documentId);
      if (document.identity_key.startsWith("prepared:")) {
        const checked = preparedDocument({ filename, schemeId: document.scheme_node_id, paperId: document.paper_node_id,
          attemptId: document.attempt_id, sourceType: document.source_type, seriesNumber: document.series_number,
          seriesStatus: document.series_status, kind: document.document_kind });
        if (checked.identityKey !== document.identity_key) return response({ error: "Prepared filename does not match document." },400);
      }
      const bytes = await boundedBytes(request.body, 12 * 1024 * 1024);
      const pageCount = document.identity_key.startsWith("prepared:") ? (await edgeExtractor.inspect(bytes)).pageCount : null;
      return response({ fileId: await repository.importFile(actor, documentId, { filename, bytes, pageCount }), pageCount });
    }

    const bytes = await boundedBytes(request.body, 700_000);
    const { action, id, revision, input } = JSON.parse(new TextDecoder().decode(bytes));
    const pin = { id, revision };
    switch (action) {
      case "register-staged-sep2026": {
        const {registerStaged}=await import("@/lib/academic/question-bank/staged-replacement.mjs");
        const {env}=getCloudflareContext();
        return response({questions:await registerStaged({actor,bank,bucket:env.USER_RESOURCES_R2},input?.name)},201);
      }
      case "replace-staged-sep2026": {
        const {replaceStaged}=await import("@/lib/academic/question-bank/staged-replacement.mjs");
        const {env}=getCloudflareContext();
        return response(await replaceStaged({actor,db,bucket:env.USER_RESOURCES_R2},input));
      }
      case "direct-question-validate":
      case "direct-question-upload": {
        const { validateDirectQuestions } = await import("@/lib/academic/question-bank/direct-submission.mjs");
        try {
          const questions = validateDirectQuestions(input);
          const validateOnly = action === "direct-question-validate";
          return response({ questions: await bank.saveQuestionBatch(actor, questions, { validateOnly, schemaVersion: input.schemaVersion, paper:input.paper, section:input.section }) }, validateOnly ? 200 : 201);
        } catch (error) {
          if (!error.issues) throw error;
          return response({ issues: error.issues }, error.status);
        }
      }
      case "publish-academic":
      case "retry-publication": {
        const {academicPublication}=await import("@/lib/academic/publishing/service.mjs");
        const service=academicPublication({db,repository,ingestion});
        return response({jobs:action==="publish-academic"?await service.publish(actor,id,input):await service.retry(actor,id)});
      }
      case "classification-rule": await intelligence.registerRule(actor, revision, input?.settings); break;
      case "classification-candidate": return response(await intelligence.candidate(actor, pin, input.other, input.ruleRevision));
      case "classification-review": await intelligence.reviewCandidate(actor, id, input.state, input.evidence); break;
      case "classification-coverage": await intelligence.recordCoverage(actor, id, input.fileId, input.evidence); break;
      case "classification-score": return response(await intelligence.calculate(actor, pin, input));
      case "syllabus-pin": return response({ generation: await applicability.pinAttempt(actor, input) });
      case "amendment": return response({ amendmentId: await applicability.registerAmendment(actor, input) });
      case "amendment-review": await applicability.reviewAmendment(actor, id, input.state, input.notes); break;
      case "amendment-candidate-review": await applicability.reviewCandidate(actor, id, input.question, input.state, input.notes); break;
      case "amendment-detect": await applicability.detectAffected(actor, id); break;
      case "applicability-decision": return response({ decisionId: await applicability.decide(actor, pin, input) });
      case "prepared-discover": return response({ documentId: await repository.discover(actor, preparedDocument(input)) });
      case "discover":
        if (input?.identityKey?.startsWith("prepared:")) return response({ error: "Use prepared-discover." },400);
        return response({ documentId: await repository.discover(actor, input) });
      case "rights": await repository.setRights(actor, id, input); break;
      case "document-stage": await repository.transition(actor, id, input); break;
      case "link": await repository.linkDocuments(actor, id, input.targetId, input.relationship); break;
      case "enqueue": return response({ jobId: await ingestion.enqueue(actor, id, input) });
      case "review": return response({ revision: await ingestion.decide(actor, id, input) });
      case "scenario": return response(await bank.saveScenario(actor, input));
      case "question": return response(await bank.saveQuestion(actor, input));
      case "direct-occurrences-verify": return response({ occurrenceIds: await bank.verifyDirectOccurrences(actor, input) }, 201);
      case "direct-occurrence-verify": return response({ occurrenceId: await bank.verifyDirectOccurrence(actor, id, revision, input) }, 201);
      case "archive-published-question":
      case "restore-published-question": {
        if (!actor.capabilities.includes("academic.publish")) return response({error:"Academic publication permission required."},403);
        if(typeof id!=="string"||!Number.isSafeInteger(revision)||revision<1) return response({error:"Valid question revision required."},422);
        const result=action==="archive-published-question"?
          await db.prepare(`INSERT INTO cp_question_publication_archive(question_id,revision,archived_by,reason)
            SELECT question_id,revision,?, 'Staff removed published question' FROM question_versions
            WHERE question_id=? AND revision=? AND state='published' ON CONFLICT DO NOTHING`).bind(actor.id,id,revision).run():
          await db.prepare("DELETE FROM cp_question_publication_archive WHERE question_id=? AND revision=?").bind(id,revision).run();
        if(!result.meta.changes)return response({error:"Question status has changed."},409);
        return response({ok:true});
      }
      case "delete-direct-draft":
      case "restore-direct-draft": {
        if (!actor.capabilities.includes("academic.publish")) return response({error:"Academic publication permission required."},403);
        if (typeof id!=="string" || !Number.isSafeInteger(revision) || revision<1) return response({error:"A valid question revision is required."},422);
        const deleting=action==="delete-direct-draft";
        const result=await db.prepare(`
          UPDATE cp_direct_question_submissions
          SET deleted_at=CASE WHEN ?1=1 THEN CURRENT_TIMESTAMP END, deleted_by=CASE WHEN ?1=1 THEN ?2 END
          WHERE question_id=?3 AND revision=?4 AND (deleted_at IS NULL)=?1
          AND EXISTS (SELECT 1 FROM question_versions q WHERE q.question_id=?3 AND q.revision=?4 AND q.state='draft')`).bind(Number(deleting),actor.id,id,revision).run();
        if (!result.meta.changes) return response({error:"The draft is unavailable or its status has changed."},409);
        return response({ok:true});
      }
      case "publish-direct-question": {
        if (!actor.capabilities.includes("academic.publish")) return response({error:"Academic publication permission required."},403);
        if (typeof id!=="string" || !Number.isSafeInteger(revision) || revision<1 || typeof input?.evidence!=="string" || !input.evidence.trim())
          return response({error:"A revision and academic review notes are required."},422);
        const record=await db.prepare("SELECT q.state,s.deleted_at FROM cp_direct_question_submissions s JOIN question_versions q ON q.question_id=s.question_id AND q.revision=s.revision WHERE s.question_id=? AND s.revision=?").bind(id,revision).first();
        if (!record) return response({error:"Uploaded revision unavailable."},404);
        if (record.deleted_at) return response({error:"Restore the draft before publishing it."},409);
        if (record.state==="published") return response({ok:true});
        if (record.state!=="draft") return response({error:"Only draft revisions can be published."},409);
        await bank.publishQuestion(actor,id,revision,input.evidence.trim());
        return response({ok:true});
      }
      case "publish-question": await bank.publishQuestion(actor, id, revision, input.evidence); break;
      case "occurrence": return response({ occurrenceId: await bank.addOccurrence(actor, id, revision, input) });
      case "answer-from-pdf": return response(await answers.register(actor,input));
      case "answer-task": await coverage.update(actor,input); break;
      case "direct-answer-upload": {
        if(input?.schemaVersion!==1 || !Array.isArray(input.answers) || !input.answers.length || input.answers.length>20)
          return response({error:"Supply one to twenty answers with schemaVersion 1."},422);
        const records=[];
        for(const [index,item] of input.answers.entries()){
          if(typeof item?.id!=="string" || !Number.isSafeInteger(item.revision) || item.revision<1 || !item.answer){
            records.push({index,status:"rejected",reason:"Question id, positive revision and answer required."});continue;
          }
          try {
            if(typeof item.answer!=="object" || Array.isArray(item.answer) ||
              Object.keys(item.answer).some(key=>!["origin","source","blocks","keys","rubric"].includes(key)))
              throw new Error("Unsupported answer shape. Use origin, source, blocks, keys and rubric.");
            const answerId=await bank.saveAnswer(actor,item.id,item.revision,item.answer,null,true);
            records.push({index,id:item.id,revision:item.revision,status:"registered",answerId});
          }catch(error){records.push({index,id:item.id,status:"rejected",reason:error.message.slice(0,200)});}
        }
        return response({records});
      }
      case "answer": return response({ answerId: await bank.saveAnswer(actor, id, revision, input) });
      case "publish-answer": await bank.publishAnswer(actor, id, input.evidence); break;
      default: return response({ error: "Unsupported academic action." }, 400);
    }
    return response({ ok: true });
  } catch (error) {
    return response({ error: "Academic operation failed. Check the input and permissions." }, adminAuthorizationStatus(error) ?? error.status ?? 400);
  }
}

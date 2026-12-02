import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminAuthorizationStatus, requireAdminCapability } from "@/lib/authorization/server";
import { hasAdminCapability } from "@/lib/authorization/capabilities.mjs";
import { academicIngestion } from "@/lib/academic/ingestion/runtime.mjs";
import { createDocumentRepository } from "@/lib/academic/repository/service.mjs";
import { createQuestionBank } from "@/lib/academic/question-bank/service.mjs";
import { createQuestionIntelligence } from "@/lib/academic/intelligence/service.mjs";
import { createApplicabilityService } from "@/lib/academic/applicability/service.mjs";
import { boundedBytes } from "@/lib/resources/inspection";

const capabilities = ["academic.read", "academic.edit", "academic.publish"];
const response = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function context(permission) {
  const admin = await requireAdminCapability(permission);
  const actor = { id: admin.user.id, capabilities: capabilities.filter(capability => hasAdminCapability(admin.role, capability)) };
  const { env } = getCloudflareContext();
  return {
    actor, ingestion: academicIngestion(env),
    repository: createDocumentRepository({ db: env.DB, bucket: env.USER_RESOURCES_R2 }),
    bank: createQuestionBank({ db: env.DB }),
    intelligence: createQuestionIntelligence({ db: env.DB }),
    applicability: createApplicabilityService({ db: env.DB }),
  };
}

export async function GET(request) {
  try {
    const { actor, ingestion, repository, intelligence, applicability } = await context("academic.read");
    const params = new URL(request.url).searchParams;
    const documentId = params.get("document");
    if (params.has("classification-reviews")) return response({ reviews: await intelligence.reviewQueue(actor) });
    if (params.has("amendment-reviews")) return response({ reviews: await applicability.queue(actor, { amendmentId: params.get("amendment-reviews") }) });
    if (params.has("score")) {
      const score = await intelligence.explain(actor, params.get("score"));
      return score ? response(score) : response({ error: "Score unavailable." }, 404);
    }
    const jobId = params.get("job");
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
    const { actor, ingestion, repository, bank, intelligence, applicability } = await context("academic.edit");
    if (!request.body) return response({ error: "Request body required." }, 400);
    if (request.headers.get("content-type") === "application/pdf") {
      const documentId = new URL(request.url).searchParams.get("document");
      const filename = request.headers.get("x-ca-filename");
      if (!documentId || !filename) return response({ error: "Document and filename required." }, 400);
      const bytes = await boundedBytes(request.body, 12 * 1024 * 1024);
      return response({ fileId: await repository.importFile(actor, documentId, { filename, bytes }) });
    }

    const bytes = await boundedBytes(request.body, 700_000);
    const { action, id, revision, input } = JSON.parse(new TextDecoder().decode(bytes));
    const pin = { id, revision };
    switch (action) {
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
      case "discover": return response({ documentId: await repository.discover(actor, input) });
      case "rights": await repository.setRights(actor, id, input); break;
      case "document-stage": await repository.transition(actor, id, input); break;
      case "link": await repository.linkDocuments(actor, id, input.targetId, input.relationship); break;
      case "enqueue": return response({ jobId: await ingestion.enqueue(actor, id, input) });
      case "review": return response({ revision: await ingestion.decide(actor, id, input) });
      case "scenario": return response(await bank.saveScenario(actor, input));
      case "question": return response(await bank.saveQuestion(actor, input));
      case "publish-question": await bank.publishQuestion(actor, id, revision, input.evidence); break;
      case "occurrence": return response({ occurrenceId: await bank.addOccurrence(actor, id, revision, input) });
      case "answer": return response({ answerId: await bank.saveAnswer(actor, id, revision, input) });
      case "publish-answer": await bank.publishAnswer(actor, id, input.evidence); break;
      default: return response({ error: "Unsupported academic action." }, 400);
    }
    return response({ ok: true });
  } catch (error) {
    return response({ error: "Academic operation failed. Check the input and permissions." }, adminAuthorizationStatus(error) ?? error.status ?? 400);
  }
}

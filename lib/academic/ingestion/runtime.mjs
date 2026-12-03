import { createQuestionIntelligence } from "../intelligence/service.mjs";
import { createDocumentRepository } from "../repository/service.mjs";
import { createIngestionService } from "./service.mjs";
import { edgeExtractor } from "./edge-extractor.mjs";

export function academicIngestion(env) {
  return createIngestionService({
    db: env.DB,
    repository: createDocumentRepository({ db: env.DB, bucket: env.USER_RESOURCES_R2 }),
    extractor: edgeExtractor,
    pipelineVersion: "edge-native-v1",
  });
}

export async function runScheduledAcademicIngestion(env) {
  if (!env.DB || !env.USER_RESOURCES_R2) return;
  const ingestion = academicIngestion(env);
  const result = await ingestion.runNext({
    id: "academic-ingestion-worker",
    capabilities: ["academic.read", "academic.edit"],
  });
  if (result?.error) console.warn("Academic ingestion step", result.id, result.error);
  const {academicPublication}=await import("../publishing/service.mjs");
  await academicPublication({db:env.DB,bucket:env.USER_RESOURCES_R2,ingestion,
    repository:createDocumentRepository({db:env.DB,bucket:env.USER_RESOURCES_R2})}).runNext();
  await createQuestionIntelligence({db:env.DB}).refreshPriority({
    id: "academic-ingestion-worker",
    capabilities: ["academic.edit"],
  });
}

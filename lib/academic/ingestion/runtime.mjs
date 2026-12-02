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
  const result = await academicIngestion(env).runNext({
    id: "academic-ingestion-worker",
    capabilities: ["academic.read", "academic.edit"],
  });
  if (result?.error) console.warn("Academic ingestion step", result.id, result.error);
}

import { createIngestionService } from "./service.mjs";
import { createLocalExtractor } from "./local-extractor.mjs";

/** Run in a private Node processing worker. Only explicitly enqueued jobs are eligible. */
export async function runIngestionBatch({ db, repository, actor, extractor = createLocalExtractor(), limit = 4 }) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 8) throw new RangeError("Invalid worker batch size");
  const ingestion = createIngestionService({ db, repository, extractor });
  const results = [];
  for (let step = 0; step < limit; step++) {
    const result = await ingestion.runNext(actor);
    if (!result) break;
    results.push(result);
    if (result.error) break;
  }
  return results;
}

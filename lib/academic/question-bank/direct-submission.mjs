import { hierarchy, text } from "./content.mjs";

const fields = new Set([
  "id", "expectedRevision", "title", "taxonomyRevisionId", "chapterId",
  "format", "marksHalf", "parts", "academicLinks", "source", "historicalOccurrences",
]);
const identifier = /^[\w.:-]{1,100}$/;

export function validateDirectQuestions(input) {
  function reject(code, path) {
    throw Object.assign(new Error("Invalid direct question submission"), {
      status: 422, issues: [{ code, path }],
    });
  }
  if (!input || typeof input !== "object" ||
      Object.keys(input).some(key => !["schemaVersion", "questions"].includes(key))) {
    reject("INVALID_SUBMISSION", "");
  }
  if (input.schemaVersion !== 1) reject("UNSUPPORTED_VERSION", "/schemaVersion");
  if (!Array.isArray(input.questions) || !input.questions.length || input.questions.length > 20) {
    reject("INVALID_BATCH_SIZE", "/questions");
  }
  const ids = new Set();
  for (const [index, question] of input.questions.entries()) {
    const path = "/questions/" + index;
    if (!question || typeof question !== "object" || Array.isArray(question)) reject("INVALID_QUESTION", path);
    for (const key of Object.keys(question)) {
      if (!fields.has(key)) reject("UNKNOWN_FIELD", path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1"));
    }
    for (const key of ["id", "taxonomyRevisionId", "chapterId"]) {
      if (typeof question[key] !== "string" || !identifier.test(question[key])) {
        reject("INVALID_IDENTIFIER", path + "/" + key);
      }
    }
    if (ids.has(question.id)) reject("DUPLICATE_QUESTION", path + "/id");
    ids.add(question.id);
    if (!Number.isSafeInteger(question.expectedRevision) || question.expectedRevision < 0) {
      reject("INVALID_REVISION", path + "/expectedRevision");
    }
    try {
      text(question.title, "question title", 400);
    } catch {
      reject("INVALID_TITLE", path + "/title");
    }
    if (question.academicLinks !== undefined && (!Array.isArray(question.academicLinks) ||
        question.academicLinks.length > 30 || question.academicLinks.some(link =>
          !link || typeof link.nodeId !== "string" || !identifier.test(link.nodeId) ||
          Object.keys(link).some(key => !["nodeId", "primary"].includes(key)) ||
          (link.primary !== undefined && typeof link.primary !== "boolean")))) {
      reject("INVALID_ACADEMIC_LINKS", path + "/academicLinks");
    }
    const history = question.historicalOccurrences ?? [];
    if (!Array.isArray(history) || history.length > 50) reject("INVALID_OCCURRENCE_COUNT", path + "/historicalOccurrences");
    const sources = history.map((source, index) => ({source, sourcePath: path + "/historicalOccurrences/" + index}));
    if (question.source !== undefined) sources.unshift({source: question.source, sourcePath: path + "/source"});
    for (const {source, sourcePath} of sources) {
      const fields = new Set(["type", "attemptId", "series", "originalNumber", "referenceUrl", "page", "pageEnd", "marksHalf", "evidence", "documentId"]);
      if (!source || typeof source !== "object" || Array.isArray(source) ||
          Object.keys(source).some(key => !fields.has(key))) reject("INVALID_SOURCE", sourcePath);
      if (!["PYQ", "RTP", "MTP", "SM", "CUSTOM"].includes(source.type)) {
        reject("INVALID_SOURCE_TYPE", sourcePath + "/type");
      }
      for (const key of ["attemptId", "documentId"]) {
        if (source[key] !== undefined && (typeof source[key] !== "string" || !identifier.test(source[key]))) {
          reject("INVALID_IDENTIFIER", sourcePath + "/" + key);
        }
      }
      if (["PYQ", "RTP", "MTP"].includes(source.type) && !source.attemptId) {
        reject("ATTEMPT_REQUIRED", sourcePath + "/attemptId");
      }
      for (const key of ["series", "page", "pageEnd"]) {
        if (source[key] !== undefined && (!Number.isSafeInteger(source[key]) || source[key] < 1)) {
          reject("INVALID_SOURCE_NUMBER", sourcePath + "/" + key);
        }
      }
      if (source.pageEnd !== undefined && (source.page === undefined || source.pageEnd < source.page)) {
        reject("INVALID_PAGE_RANGE", sourcePath + "/pageEnd");
      }
      if (source.marksHalf !== undefined &&
          (!Number.isInteger(source.marksHalf) || source.marksHalf < 0 || source.marksHalf > 400)) {
        reject("INVALID_MARKS", sourcePath + "/marksHalf");
      }
      if (source.evidence !== undefined &&
          (typeof source.evidence !== "string" || !source.evidence.trim() || source.evidence.length > 4000)) {
        reject("INVALID_EVIDENCE", sourcePath + "/evidence");
      }
      if (source.series !== undefined && source.type !== "MTP") reject("UNSUPPORTED_SERIES", sourcePath + "/series");
      try {
        text(source.originalNumber, "original question number", 100);
      } catch {
        reject("INVALID_SOURCE_NUMBER", sourcePath + "/originalNumber");
      }
      if (source.type !== "CUSTOM" || source.referenceUrl !== undefined) {
        try {
          const url = new URL(text(source.referenceUrl, "source reference", 2000));
          if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid source URL");
        } catch {
          reject("INVALID_SOURCE_URL", sourcePath + "/referenceUrl");
        }
      }
    }
    try {
      hierarchy(question);
    } catch {
      reject("INVALID_QUESTION_STRUCTURE", path + "/parts");
    }
  }
  return input.questions;
}

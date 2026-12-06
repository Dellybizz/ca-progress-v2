import katex from "katex";
import { blocks, hierarchy, text } from "./content.mjs";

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
      Object.keys(input).some(key => !(input.schemaVersion === 3 ? ["schemaVersion", "questions", "paper", "section"] : ["schemaVersion", "questions"]).includes(key))) {
    reject("INVALID_SUBMISSION", "");
  }
  if (![1, 2, 3].includes(input.schemaVersion)) reject("UNSUPPORTED_VERSION", "/schemaVersion");
  if (!Array.isArray(input.questions) || !input.questions.length || input.questions.length > 20) {
    reject("INVALID_BATCH_SIZE", "/questions");
  }
  if (input.schemaVersion === 3) {
    const p=input.paper, s=input.section;
    if (!p || typeof p !== "object" || Array.isArray(p) || !identifier.test(p.paperId ?? "") ||
      !identifier.test(p.attemptId ?? "") || !["PYQ","RTP","MTP","SM","CUSTOM"].includes(p.sourceType) ||
      !p.paperRules || typeof p.paperRules !== "object" || !s || ![1,2].includes(s.part) ||
      s.type !== (s.part === 1 ? "mcq" : "descriptive") ||
      JSON.stringify(p).length > 32000 || JSON.stringify(s).length > 2000) reject("INVALID_PAPER_METADATA", "/paper");
  }
  const ids = new Set();
  for (const [index, question] of input.questions.entries()) {
    const path = "/questions/" + index;
    if (!question || typeof question !== "object" || Array.isArray(question)) reject("INVALID_QUESTION", path);
    for (const key of Object.keys(question)) {
      if (!fields.has(key) && !(input.schemaVersion===3 && key==="assessment")) reject("UNKNOWN_FIELD", path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1"));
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
    if (input.schemaVersion === 3) validateAssessment(question,input,path,reject);
    if (input.schemaVersion >= 2) {
      validateRichParts(question.parts, path + "/parts", reject);
    }
    try {
      hierarchy(question);
    } catch {
      reject("INVALID_QUESTION_STRUCTURE", path + "/parts");
    }
  }
  return input.questions;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

function validateRichParts(parts, path, reject) {
  const partFields = ["key", "label", "format", "blocks", "options", "marksHalf",
    "parentKey", "choiceGroup", "scenario", "independent"];
  const hasOnly = (object, fields) => object && typeof object === "object" &&
    !Array.isArray(object) && Object.keys(object).every(key => fields.includes(key));
  const groups = new Map();
  const siblingGroups = new Map();

  function validateBlocks(values, location) {
    if (!Array.isArray(values) || values.length > 150) reject("INVALID_CONTENT_BLOCKS", location);
    for (const [index, block] of values.entries()) {
      const at = location + "/" + index;
      let normalized;
      try {
        [normalized] = blocks([block]);
      } catch {
        reject("INVALID_CONTENT_BLOCK", at);
      }
      if (JSON.stringify(canonical(block)) !== JSON.stringify(canonical(normalized))) {
        reject("UNSUPPORTED_CONTENT_FIELD", at);
      }
      if (["diagram", "image"].includes(block.type) && (!block.src || block.assetId !== undefined)) {
        reject("EMBEDDED_DIAGRAM_REQUIRED", at);
      }
      const cells = block.rows?.flat() ?? [];
      const math = [block.latex, ...[block, ...cells].flatMap(item =>
        (item.runs ?? []).filter(run => run.type === "math").map(run => run.latex))];
      try {
        for (const latex of math) {
          if (latex !== undefined) katex.renderToString(latex, {
            trust: false, throwOnError: true, maxExpand: 500, maxSize: 12,
          });
        }
      } catch {
        reject("INVALID_FORMULA", at);
      }
      for (const item of [block, ...cells]) {
        const strings = typeof item === "string" ? [item] :
          [item.text, ...(item.runs ?? []).filter(run => run.type === "text").map(run => run.text)];
        if (strings.some(value => typeof value === "string" && /[\r\n\t]/u.test(value))) {
          reject("USE_EXPLICIT_BLOCKS_OR_BREAKS", at);
        }
      }
    }
  }

  if (!Array.isArray(parts) || parts.length < 1 || parts.length > 80) reject("INVALID_PARTS", path);
  for (const [index, part] of parts.entries()) {
    const at = path + "/" + index;
    if (!hasOnly(part, partFields) ||
        (part.independent !== undefined && typeof part.independent !== "boolean") ||
        (part.scenario != null && !hasOnly(part.scenario, ["id", "revision"]))) reject("INVALID_PART_FIELDS", at);
    validateBlocks(part.blocks, at + "/blocks");
    const options = part.options === undefined ? [] : part.options;
    if (!Array.isArray(options) || options.length > 12) reject("INVALID_OPTIONS", at + "/options");
    for (const [i, option] of options.entries()) {
      const optionPath = at + "/options/" + i;
      if (!hasOnly(option, ["key", "label", "blocks"])) reject("INVALID_OPTION_FIELDS", optionPath);
      validateBlocks(option.blocks, optionPath + "/blocks");
    }
    const siblings = siblingGroups.get(part.parentKey ?? null) ?? [];
    siblingGroups.set(part.parentKey ?? null, siblings);
    const group = part.choiceGroup ?? null;
    siblings.push(group);
    if (group !== null) {
      if (part.marksHalf == null) reject("CHOICE_MARKS_REQUIRED", at + "/marksHalf");
      const key = JSON.stringify([part.parentKey ?? null, group]);
      const alternatives = groups.get(key) ?? [];
      alternatives.push({ at, index: siblings.length - 1 });
      groups.set(key, alternatives);
    }
  }
  for (const alternatives of groups.values()) {
    const first = alternatives[0];
    if (alternatives.length < 2 || alternatives.some((entry, i) => entry.index !== first.index + i)) {
      reject("INVALID_CHOICE_GROUP", first.at + "/choiceGroup");
    }
  }
}

function validateAssessment(question,input,path,reject) {
  const a=question.assessment;
  const at=path+"/assessment";
  const allowed=["part","questionNumber","subquestionNumber","chapterId","chapterName","marks","originalPages","difficultyScore",
    "estimatedMinutes","timeLengthinessScore","rationale","sharedCaseId","sourceType","attemptId","section","subparts","alternatives",
    "officialAnswerOptionKey","officialAnswerStatus","officialAnswerNote","officialAcceptedOptionKeys"];
  if (!a || typeof a!=="object" || Array.isArray(a) || Object.keys(a).some(k=>!allowed.includes(k)) ||
      JSON.stringify(a).length>24000 || a.part!==input.section.part || a.attemptId!==input.paper.attemptId ||
      a.sourceType!==input.paper.sourceType || a.chapterId!==question.chapterId || a.marks*2!==question.marksHalf ||
      question.source?.attemptId!==a.attemptId || question.source?.type!==a.sourceType ||
      !Number.isSafeInteger(a.questionNumber) || a.questionNumber<1 ||
      ![a.difficultyScore,a.timeLengthinessScore].every(n=>Number.isInteger(n)&&n>=0&&n<=100) ||
      !Number.isFinite(a.estimatedMinutes)||a.estimatedMinutes<=0||a.estimatedMinutes>600 ||
      !Array.isArray(a.originalPages)||!a.originalPages.length||a.originalPages.some(n=>!Number.isSafeInteger(n)||n<1)) {
    reject("INVALID_ASSESSMENT",at);
  }
  if (a.part===1 && !["mcq","case-mcq","true-false"].includes(question.format)) reject("INVALID_ASSESSMENT_PART",at);
  const options=new Set((question.parts??[]).flatMap(p=>(p.options??[]).map(o=>o.key)));
  if(a.officialAnswerOptionKey!=null&&!options.has(a.officialAnswerOptionKey)) reject("INVALID_ANSWER_KEY",at);
  if(a.officialAcceptedOptionKeys!=null&&(!Array.isArray(a.officialAcceptedOptionKeys)||!a.officialAcceptedOptionKeys.length||
      a.officialAcceptedOptionKeys.some(k=>!options.has(k)))) reject("INVALID_ANSWER_KEY",at);
}

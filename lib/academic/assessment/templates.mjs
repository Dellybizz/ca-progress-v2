const defaults = Object.freeze({
  strict: true,
  retakes: Object.freeze({ maxAttempts: 1, cooldownMs: 0 }),
  release: Object.freeze({ mode: "manual", answers: "on-result-release" }),
  scoring: Object.freeze({ defaultWrongHalf: 0, floorHalf: 0 }),
});

export const TEST_TEMPLATES = Object.freeze([
  { kind:"quick", label:"Quick Test", marksHalf:20, durationMinutes:15 },
  { kind:"chapter", label:"Chapter Test", marksHalf:50, durationMinutes:45 },
  { kind:"multi-chapter", label:"Multi-Chapter Test" },
  { kind:"half-syllabus", label:"Half Syllabus Test", marksHalf:100, durationMinutes:90 },
  { kind:"full-mock", label:"Full Syllabus Mock", marksHalf:200, durationMinutes:180 },
  { kind:"original-pyq", label:"Original Previous Year Paper", sourceType:"PYQ", officialInstructions:true },
  { kind:"rtp-mtp", label:"RTP or MTP-based Test", sourceTypes:["RTP","MTP"] },
  { kind:"custom", label:"Custom Test" },
  { kind:"scheduled-mock", label:"Scheduled Mock Examination", scheduled:true },
].map(entry=>Object.freeze({...defaults,...entry})));

export function integer(value,min=0) {
  return Number.isSafeInteger(value)&&value>=min;
}

export function validateTemplate(template) {
  const definition=TEST_TEMPLATES.find(entry=>entry.kind===template.kind);
  if (!definition||template.strict!==true||!integer(template.durationMinutes,1)||!integer(template.marksHalf,1)
    ||!integer(template.retakes?.maxAttempts,1)||!integer(template.retakes?.cooldownMs)
    ||!["immediate","manual","scheduled"].includes(template.release?.mode)
    ||!["never","on-result-release","scheduled"].includes(template.release?.answers)
    ||!integer(template.scoring?.defaultWrongHalf)||template.scoring?.floorHalf!==0) {
    throw new Error("Invalid strict test template");
  }
  if (template.release.mode==="scheduled"&&!integer(template.release.resultAt)
    ||template.release.answers==="scheduled"&&!integer(template.release.answersAt)) throw new Error("Release time required");
  if ((definition.scheduled||template.window) && (!integer(template.window?.opensAt)||!integer(template.window?.closesAt)
    ||template.window.opensAt>=template.window.closesAt)) throw new Error("Scheduled mock window required");
  if (definition.officialInstructions && (!template.source?.fileId || template.source.sourceType!=="PYQ"
    ||typeof template.source.instructions!=="string"||!template.source.instructions.trim()
    ||!template.source.originalAttemptId||template.source.approved!==true)) throw new Error("Reviewed original paper instructions required");
  if (definition.sourceTypes && (!template.source?.fileId || !definition.sourceTypes.includes(template.source.sourceType))) {
    throw new Error("An RTP or MTP source pin is required");
  }
  return template;
}

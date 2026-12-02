export const RULE_KEY = "academic-intelligence";
export const INITIAL_RULE = {
  algorithm: "academic-intelligence-v1",
  detector: { reworded: 0.78, variant: 0.62, concept: 0.48 },
  priority: {
    weights: { examFrequency: 35, recency: 20, syllabusImportance: 20, rtpMtpFrequency: 15, amendmentRelevance: 10 },
    thresholds: [[90,"very-high"],[75,"hot"],[50,"important"],[0,"standard"]],
    minimumPyqAttempts: 4,
    minimumSupplementAttempts: 2,
    recencyHorizonMonths: 36,
  },
  difficulty: {
    weights: { conceptComplexity: 25, reasoning: 25, solvingSteps: 20, solvingTime: 15, traps: 15 },
    thresholds: [[70,"hard"],[35,"medium"],[0,"easy"]],
    subjectAdjustments: {},
  },
};

function number(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function validateRule(rule) {
  if (rule?.algorithm !== INITIAL_RULE.algorithm) throw new Error("Unsupported intelligence algorithm");
  for (const field of ["reworded","variant","concept"]) {
    if (!number(rule.detector?.[field], 0, 1)) throw new Error("Invalid similarity threshold");
  }
  for (const key of ["priority","difficulty"]) {
    const { weights, thresholds } = rule[key] ?? {};
    const required = Object.keys(INITIAL_RULE[key].weights);
    if (!weights || Object.keys(weights).length !== required.length
      || !required.every(name => number(weights[name],0,100))
      || required.reduce((total, name) => total + weights[name], 0) !== 100) throw new Error("Weights must total 100");
    const labels = INITIAL_RULE[key].thresholds.map(entry => entry[1]);
    if (!Array.isArray(thresholds) || thresholds.length !== labels.length || thresholds.at(-1)?.[0] !== 0
      || thresholds.some(([min, label], index) => !Number.isInteger(min) || !number(min,0,100)
        || label !== labels[index] || (index && thresholds[index-1][0] <= min))) throw new Error("Invalid classification thresholds");
  }
  for (const key of ["minimumPyqAttempts","minimumSupplementAttempts","recencyHorizonMonths"]) {
    if (!Number.isInteger(rule.priority[key]) || rule.priority[key] < 1) throw new Error("Invalid coverage or recency setting");
  }
  for (const adjustment of Object.values(rule.difficulty.subjectAdjustments ?? {})) {
    if (!number(adjustment,-25,25)) throw new Error("Invalid subject adjustment");
  }
  return rule;
}

const result = (status, reason, factors = {}, score = null, category = null, adjustment = 0) =>
  ({ status, reason, factors, score, category, adjustment });

function weighted(rule, factors, adjustment = 0) {
  if (!Object.keys(rule.weights).every(key => number(factors[key],0,100))) return result("unclassified","missing-or-invalid-factor",factors);
  const subtotal = Object.entries(rule.weights).reduce((sum,[key,weight]) => sum+factors[key]*weight,0)/100;
  const score = Math.round(Math.min(100,Math.max(0,subtotal+adjustment)));
  return { ...result("scored","weighted-normalised-factors",factors,score,rule.thresholds.find(([min])=>score>=min)[1],adjustment),
    contributions: Object.fromEntries(Object.entries(rule.weights).map(([key,weight])=>[key,factors[key]*weight/100])) };
}

function month(key) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(key ?? "");
  return match ? +match[1]*12 + +match[2]-1 : null;
}

export function scorePriority(rule, { eligibility, coverage, metrics, targetMonth, syllabusImportance, amendmentRelevance }) {
  if (eligibility !== "applicable") return result("ineligible","question-requires-verified-current-applicability");
  const target = month(targetMonth);
  const pyq = coverage.pyqAttempts.length;
  const supplement = coverage.rtpMtpAttempts.length;
  if (target === null || pyq < rule.minimumPyqAttempts || supplement < rule.minimumSupplementAttempts) {
    return result("provisional","insufficient-reviewed-dataset");
  }
  const last = month(metrics.lastAppearance);
  return weighted(rule,{
    examFrequency: 100*metrics.distinctPyqAttempts/pyq,
    recency: last === null ? 0 : 100*Math.max(0,1-(target-last)/rule.recencyHorizonMonths),
    syllabusImportance,
    rtpMtpFrequency: 100*metrics.distinctSupplementAttempts/supplement,
    amendmentRelevance,
  });
}

export function scoreDifficulty(rule, { subject, factors, eligible }) {
  if (!eligible) return result("ineligible","question-requires-verified-content");
  const inputs = Object.fromEntries(Object.keys(rule.weights).map(key=>[key,factors[key] ?? null]));
  return weighted(rule,inputs,Object.hasOwn(rule.subjectAdjustments ?? {},subject) ? rule.subjectAdjustments[subject] : 0);
}

export const QUESTION_FORMATS = Object.freeze(["mcq","case-mcq","descriptive","practical","legal-case","multi-part","true-false","table"]);
const textTypes = ["text","paragraph","footnote","instruction"];
const answerTypes = ["explanation","final-answer","working-note","statutory-provision","alternative-method","common-mistake"];

export function text(value, label, limit = 16000) {
  if (typeof value !== "string" || !value.trim() || value.length > limit) throw new Error(`Invalid ${label}`);
  return value;
}

function identifier(value) {
  if (!/^[\w.:-]{1,100}$/.test(value ?? "")) throw new Error("Invalid content identifier");
  return value;
}

export function marks(value) {
  if (value == null) return null;
  if (!Number.isInteger(value) || value < 0 || value > 400) throw new Error("Invalid half-marks");
  return value;
}

/** Rebuild each block from its allowlist, including at read time. */
export function blocks(values, answer = false) {
  if (!Array.isArray(values) || values.length > 150) throw new Error("Invalid content blocks");
  return values.map(value => {
    const type = value.type;
    if (textTypes.includes(type) || (answer && answerTypes.includes(type))) return { type, text: text(value.text, type) };
    if (type === "formula") return { type, latex: text(value.latex, "formula") };
    if (type === "table") {
      if (!Array.isArray(value.rows) || !value.rows.length || value.rows.length > 100) throw new Error("Invalid table rows");
      let width;
      const rows = value.rows.map(row => {
        if (!Array.isArray(row) || !row.length || row.length > 30) throw new Error("Invalid table row");
        width ??= row.length;
        if (row.length !== width || row.some(cell => typeof cell !== "string" || cell.length > 4000)) throw new Error("Invalid table cells");
        return [...row];
      });
      return { type, rows, ...(value.caption == null ? {} : { caption: text(value.caption, "table caption") }) };
    }
    if (type === "image" || type === "diagram") {
      return { type, assetId: identifier(value.assetId), alt: text(value.alt, "alternative text", 2000) };
    }
    throw new Error("Unsupported content block");
  });
}

export function hierarchy(input, { scenarioAvailable = () => true } = {}) {
  if (!Array.isArray(input.parts) || !input.parts.length || input.parts.length > 80 || !QUESTION_FORMATS.includes(input.format)) {
    throw new Error("Invalid question structure");
  }
  const seen = new Map();
  const positions = new Map();
  const parts = input.parts.map(raw => {
    const key = identifier(raw.key);
    const parentKey = raw.parentKey ?? null;
    const parent = seen.get(parentKey);
    const format = raw.format;
    const depth = parent ? parent.depth + 1 : 0;
    if (seen.has(key) || (parentKey !== null && !parent) || depth > 32 || !QUESTION_FORMATS.includes(format)) {
      throw new Error("Invalid parent or question part");
    }
    const ordinal = (positions.get(parentKey) ?? 0) + 1;
    positions.set(parentKey, ordinal);
    const prompt = blocks(raw.blocks);
    const inputOptions = raw.options ?? [];
    if (!Array.isArray(inputOptions) || inputOptions.length > 12) throw new Error("Invalid options");
    const options = inputOptions.map(item => ({ key: identifier(item.key), label: text(item.label, "option label", 32),
      blocks: blocks(item.blocks) }));
    const usesOptions = ["mcq","case-mcq","true-false"].includes(format);
    if ((usesOptions ? options.length < 2 : options.length > 0) || (format === "true-false" && options.length !== 2)
      || new Set(options.map(item => item.key)).size !== options.length || new Set(options.map(item => item.label)).size !== options.length
      || options.some(item => !item.blocks.length)) throw new Error("Invalid options");
    const scenario = raw.scenario ? { id: identifier(raw.scenario.id), revision: raw.scenario.revision } : null;
    if (scenario && (!Number.isInteger(scenario.revision) || scenario.revision < 1 || !scenarioAvailable(scenario))) throw new Error("Invalid scenario");
    if (format === "case-mcq" && !scenario && !parent?.effectiveScenario) throw new Error("Case question requires a scenario");
    if (raw.independent === true && (!prompt.length || (!scenario && parent?.effectiveScenario))) throw new Error("Independent part requires its full context");
    if (format === "table" && !prompt.some(block => block.type === "table")) throw new Error("Table question requires a table");
    const part = { key, parentKey, depth, ordinal, label: text(raw.label, "part label", 100), format, marksHalf: marks(raw.marksHalf),
      blocks: prompt, options, scenario, effectiveScenario: scenario ?? parent?.effectiveScenario ?? null,
      choiceGroup: raw.choiceGroup == null ? null : identifier(raw.choiceGroup), independent: raw.independent === true };
    seen.set(key, part);
    return part;
  });
  const children = new Map();
  for (const part of parts) {
    if (!children.has(part.parentKey)) children.set(part.parentKey, []);
    children.get(part.parentKey).push(part);
  }
  const totals = new Map();
  for (const part of [...parts].reverse()) {
    const next = children.get(part.key) ?? [];
    if (!next.length && (!part.blocks.length || part.format === "multi-part")) throw new Error("Empty question part");
    const subtotal = total(next, totals);
    if (next.length && subtotal !== null && part.marksHalf !== null && subtotal !== part.marksHalf) throw new Error("Part marks do not reconcile");
    totals.set(part.key, part.marksHalf ?? (next.length ? subtotal : null));
  }
  const roots = children.get(null);
  if (roots.length !== 1 || roots[0].format !== input.format || roots[0].choiceGroup) throw new Error("Invalid root question");
  const rootMarks = totals.get(roots[0].key);
  const stated = marks(input.marksHalf);
  if (stated !== null && rootMarks !== null && stated !== rootMarks) throw new Error("Question marks do not reconcile");
  return { parts, marksHalf: stated ?? rootMarks };
}

function total(parts, totals) {
  let sum = 0;
  const groups = new Map();
  let unknown = false;
  for (const part of parts) {
    const value = totals.get(part.key);
    if (value === null) {
      unknown = true;
      continue;
    }
    if (!part.choiceGroup) sum += value;
    else if (groups.has(part.choiceGroup) && groups.get(part.choiceGroup) !== value) throw new Error("Choice alternatives must have equal marks");
    else groups.set(part.choiceGroup, value);
  }
  for (const value of groups.values()) sum += value;
  return unknown ? null : marks(sum);
}

export async function fingerprint(hierarchy, scenarioBlocks) {
  const indices = new Map(hierarchy.parts.map((part, index) => [part.key, index]));
  const choiceGroups = new Map();
  const normalize = value => typeof value === "string" ? value.normalize("NFC").replace(/\s+/g, " ").trim() : value;
  const structure = [hierarchy.marksHalf, hierarchy.parts.map(part => {
    const scope = JSON.stringify([part.parentKey, part.choiceGroup]);
    if (part.choiceGroup && !choiceGroups.has(scope)) choiceGroups.set(scope, choiceGroups.size);
    return [indices.get(part.parentKey) ?? null, part.format, part.marksHalf,
      part.choiceGroup ? choiceGroups.get(scope) : null, part.blocks, part.options.map(option => option.blocks),
      part.scenario ? scenarioBlocks(part.scenario) : null];
  })];
  const bytes = new TextEncoder().encode(JSON.stringify(structure, (_, value) => normalize(value)));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), item => item.toString(16).padStart(2, "0")).join("");
}

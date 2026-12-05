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

const alignments = ["start", "center", "end"];
const inlineMarks = ["bold", "italic", "underline", "strike", "subscript", "superscript", "code"];

function integer(value, limit, label, minimum = 0) {
  if (!Number.isInteger(value) || value < minimum || value > limit) throw new Error(`Invalid ${label}`);
  return value;
}

function alignment(value) {
  if (!alignments.includes(value)) throw new Error("Invalid alignment");
  return value;
}

function layout(value) {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => !["indent", "spaceBefore", "spaceAfter", "align"].includes(key))) {
    throw new Error("Invalid block layout");
  }
  const result = {};
  for (const [key, limit] of [["indent", 8], ["spaceBefore", 96], ["spaceAfter", 96]]) {
    if (value[key] != null) result[key] = integer(value[key], limit, key);
  }
  if (value.align != null) result.align = alignment(value.align);
  return { layout: result };
}

function inline(runs) {
  if (!Array.isArray(runs) || !runs.length || runs.length > 200) throw new Error("Invalid inline content");
  return runs.map(run => {
    if (run?.type === "break") return {type: "break"};
    if (run?.type === "math") return {type: "math", latex: text(run.latex, "inline formula", 4000)};
    if (run?.type !== "text" || typeof run.text !== "string" || !run.text.length || run.text.length > 16000) {
      throw new Error("Invalid inline text");
    }
    if (run.marks != null && (!Array.isArray(run.marks) || run.marks.length > inlineMarks.length ||
        run.marks.some(mark => !inlineMarks.includes(mark)) || new Set(run.marks).size !== run.marks.length)) {
      throw new Error("Invalid inline marks");
    }
    return {type: "text", text: run.text, ...(run.marks == null ? {} : {marks: [...run.marks]})};
  });
}

function tableCell(cell) {
  if (typeof cell === "string" && cell.length <= 4000) return cell;
  if (!cell || typeof cell !== "object" || Array.isArray(cell)) throw new Error("Invalid table cell");
  if (cell.text != null && cell.runs != null) throw new Error("Use text or runs in a table cell");
  if (cell.text != null && (typeof cell.text !== "string" || cell.text.length > 4000)) throw new Error("Invalid table cell text");
  const result = cell.runs != null ? {runs: inline(cell.runs)} : {text: cell.text ?? ""};
  if (cell.rowSpan != null) result.rowSpan = integer(cell.rowSpan, 100, "row span", 1);
  if (cell.colSpan != null) result.colSpan = integer(cell.colSpan, 30, "column span", 1);
  if (cell.align != null) result.align = alignment(cell.align);
  if (cell.scope != null) {
    if (!["row", "col", "rowgroup", "colgroup"].includes(cell.scope)) throw new Error("Invalid table heading scope");
    result.scope = cell.scope;
  }
  if (cell.rule != null) {
    if (!["single", "double"].includes(cell.rule)) throw new Error("Invalid accounting rule");
    result.rule = cell.rule;
  }
  if (cell.indent != null) result.indent = integer(cell.indent, 8, "cell indent");
  return result;
}

function table(value) {
  if (!Array.isArray(value.rows) || !value.rows.length || value.rows.length > 100) throw new Error("Invalid table rows");
  const occupied = value.rows.map(() => []);
  const rows = value.rows.map((row, index) => {
    if (!Array.isArray(row) || row.length > 30) throw new Error("Invalid table row");
    let column = 0;
    return row.map(raw => {
      const cell = tableCell(raw);
      while (occupied[index][column]) column++;
      const {rowSpan = 1, colSpan = 1} = typeof cell === "string" ? {} : cell;
      if (index + rowSpan > value.rows.length || column + colSpan > 30) throw new Error("Table span exceeds the grid");
      for (let y = index; y < index + rowSpan; y++) {
        for (let x = column; x < column + colSpan; x++) {
          if (occupied[y][x]) throw new Error("Overlapping table cells");
          occupied[y][x] = true;
        }
      }
      column += colSpan;
      return cell;
    });
  });
  const width = occupied[0].length;
  if (!width || occupied.some(row => row.length !== width || row.filter(Boolean).length !== width)) {
    throw new Error("Invalid table cells");
  }
  return rows;
}

function raster(value) {
  const match = typeof value === "string" && value.length <= 240000 &&
    /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4) throw new Error("Invalid embedded image");
  const header = atob(match[2].slice(0, 16));
  const valid = {png: header.startsWith("\x89PNG\r\n\x1a\n"), jpeg: header.startsWith("\xff\xd8\xff"),
    webp: header.startsWith("RIFF") && header.slice(8, 12) === "WEBP"};
  if (!valid[match[1]]) throw new Error("Embedded image does not match its MIME type");
  return value;
}

/** Rebuild each block from its allowlist, including at read time. */
export function blocks(values, answer = false) {
  if (!Array.isArray(values) || values.length > 150) throw new Error("Invalid content blocks");
  return values.map(value => {
    const type = value?.type;
    const presentation = layout(value?.layout);
    if (textTypes.includes(type) || (answer && answerTypes.includes(type)) || type === "heading") {
      if (value.runs != null && value.text != null) throw new Error("Use text or runs in a text block");
      return {type, ...(value.runs == null ? {text: text(value.text, type)} : {runs: inline(value.runs)}),
        ...(type === "heading" && value.level != null ? {level: integer(value.level, 6, "heading level", 2)} : {}),
        ...(type === "footnote" && value.label != null ? {label: text(value.label, "footnote label", 32)} : {}), ...presentation};
    }
    if (type === "formula") {
      if (value.display != null && typeof value.display !== "boolean") throw new Error("Invalid formula display");
      return {type, latex: text(value.latex, "formula"), ...(value.display == null ? {} : {display: value.display}), ...presentation};
    }
    if (type === "table" || type === "accounting-statement") {
      return {type, rows: table(value), ...(value.caption == null ? {} : {caption: text(value.caption, "table caption")}), ...presentation};
    }
    if (type === "image" || type === "diagram") {
      return {type, ...(value.assetId != null || value.src == null ? {assetId: identifier(value.assetId)} : {}),
        alt: text(value.alt, "alternative text", 2000),
        ...(value.src == null ? {} : {src: raster(value.src), width: integer(value.width, 4096, "image width", 1),
          height: integer(value.height, 4096, "image height", 1)}),
        ...(value.caption == null ? {} : {caption: text(value.caption, "figure caption")}), ...presentation};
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
    if (format === "table" && !prompt.some(block => ["table", "accounting-statement"].includes(block.type))) throw new Error("Table question requires a table");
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

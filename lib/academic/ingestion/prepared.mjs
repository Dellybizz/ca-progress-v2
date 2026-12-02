const paperCodes = Object.freeze(["AA","LAW","TAX","COST","AUDIT","FMSM"]);
const sourceTypes = ["PYQ","RTP","MTP","SA","SM","CSB","SU","CPQ"];
const pageRoles = ["cover","instructions","questions","answers","original"];
const maxPages = 300;

export function preparedDocument(input) {
  if (!input || typeof input.filename !== "string") throw new Error("Prepared filename required");
  const match = /^CP-INT-NS-P0([1-6])-([A-Z]+)-(\d{4}-(?:0[1-9]|1[0-2])|NA)-([A-Z]+)(?:-S(\d{2,}))?(?:-(OFFICIAL|CP|AI-DRAFT))?(?:-PART(\d{2,}))?(?:-V(\d{2,}))?-(QP|ANS)\.pdf$/.exec(input.filename);
  const [, number, paper, attempt, source, series, origin, part, edition, kind] = match ?? [];
  if (!match || input.filename.length > 255 || paperCodes[Number(number)-1] !== paper || !sourceTypes.includes(source)
    || [series,part,edition].some(value => value && (!Number.isSafeInteger(Number(value)) || Number(value)<1))
    || (kind === "QP" && (origin || part)) || (kind === "ANS" && !origin)
    || (["PYQ","RTP","MTP"].includes(source) && attempt === "NA")
    || (series && !["MTP","SA"].includes(source))
    || (source === "MTP" && !series && input.seriesStatus !== "not-stated")) throw new Error("Invalid prepared filename or series");
  if (input.schemeId !== "intermediate.new-scheme" || input.paperId !== input.schemeId + ".p" + number
    || (input.attemptId ?? null) !== (attempt === "NA" ? null : input.schemeId + ":" + attempt)
    || input.sourceType !== (origin === "OFFICIAL" ? "SA" : source)
    || (input.seriesNumber ?? null) !== (series ? Number(series) : null)
    || (series && input.seriesStatus !== "verified")
    || input.kind !== (kind === "QP" ? "question-paper" : "answer")) throw new Error("Filename and academic metadata disagree");
  const family = ["INT","NS","P0"+number,paper,attempt,source,series ? "S"+Number(series) : null].filter(Boolean).join("-");
  const identityKey = "prepared:" + family + ":" + kind + (origin ? ":" + origin : "") + (part ? ":PART"+Number(part) : "");
  return { ...input, identityKey };
}

export function confirmedBoundaries(manifest, kind, pageCount) {
  if (!manifest || manifest.confirmed !== true || !Array.isArray(manifest.ranges)
    || !Number.isInteger(pageCount) || pageCount < 1 || pageCount > maxPages
    || manifest.ranges.length > pageCount) throw new Error("Confirm the document page boundaries");
  const ranges = manifest.ranges.map(({ from, to, role }) => {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || from > to || to > pageCount
      || !pageRoles.includes(role)) throw new Error("Invalid content boundary");
    return { from, to, role };
  }).sort((a,b) => a.from - b.from);
  let next = 1;
  const extraction = [];
  for (const {from,to,role} of ranges) {
    if (from !== next) throw new Error("Every page must be classified exactly once");
    next = to + 1;
    if (role === "questions" && kind !== "question-paper" || role === "answers" && kind !== "answer") {
      throw new Error("Prepared papers and answers must use separate documents");
    }
    if (role === "instructions" || role === "questions" || role === "answers") {
      for(let page=from;page<=to;page++) extraction.push(page);
    }
  }
  if (next !== pageCount + 1 || !ranges.some(r => r.role === (kind === "answer" ? "answers" : "questions"))) {
    throw new Error("Complete page boundaries and academic content required");
  }
  return { confirmed: true, pageCount, ranges, extraction };
}

export function excludeDecorations(page) {
  return { ...page, lines: page.lines.filter(line => {
    if (line.table) return true;
    const text = line.text.trim();
    if (/^CA\s+PROGRESS$/i.test(text)) return false;
    const margin = line.y <= 48 || line.y >= page.height - 48;
    return !(margin && /^(?:CA Progress\s*[-|]\s*(?:Question Paper|Answer Paper)|Page\s+\d+(?:\s+of\s+\d+)?)$/i.test(text));
  }) };
}

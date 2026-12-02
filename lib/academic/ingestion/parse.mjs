const labelPattern = /^(?:Q(?:uestion)?\s*)?(\d+)((?:\s*\([a-z0-9]+\))*)[.)]?(?:\s+(.*))?$/i;
const relativePattern = /^((?:\s*\([a-z0-9]+\))+)[. ]*\s+(.*)$/i;
const marksPattern = /(?:\((\d+(?:\.5|\.0)?)\s+marks?\)|[\u2013\u2014-]\s*(\d+(?:\.5|\.0)?)\s+marks?)\s*$/i;

function identifier(root, suffix) {
  return root + [...suffix.matchAll(/\(([a-z0-9]+)\)/gi)].map(match => `(${match[1].toLowerCase()})`).join("");
}

export function parsePages(pages, { sparseAnswer = false } = {}) {
  const questions = [], instructions = [], sections = [], scenarios = [], ambiguities = [];
  let current, section, scenario, root, firstPart, option;
  let readingInstructions = true;
  for (const page of pages) {
    for (const graphic of page.graphics) {
      ambiguities.push({ code: "graphic-placement", page: page.page, bbox: graphic });
    }
    for (const [lineIndex, line] of page.lines.entries()) {
      const locator = { page: page.page, printedLabel: page.printedLabel, y: line.y };
      if (line.table) {
        const block = { type: "table", ...line.table, locator };
        (current ? current.blocks : scenario ? scenario.blocks : instructions).push(block);
        continue;
      }
      const originalText = line.text.trim();
      const text = sparseAnswer ? originalText.replace(/^Answer(?=\s*\d)/i,"Question") : originalText;
      if (!text) continue;
      if (/^(?:part|section)(?:\s+|\s*[-–—]\s*)[A-ZIVX\d]+\b/i.test(text)) {
        section = { text, locator };
        sections.push(section);
        current = scenario = option = root = firstPart = null;
        if (page.method === "ocr") readingInstructions = true;
        continue;
      }
      if (/^(?:case scenario|case study)\s*[-–: ]*\w+/i.test(text)) {
        scenario = { id: `scenario-${scenarios.length + 1}`, heading: text, locator, blocks: [] };
        scenarios.push(scenario);
        current = option = root = firstPart = null;
        readingInstructions = false;
        continue;
      }
      const mcq = current && (page.method !== "ocr" || scenario) && /^\(([A-D])\)\s*(.*)$/.exec(text);
      if (mcq && mcq[2]) {
        const trailingMarks = marksPattern.exec(mcq[2]);
        if (trailingMarks && current.marksHalf === null) current.marksHalf = Number(trailingMarks[1] ?? trailingMarks[2]) * 2;
        option = { label: mcq[1], blocks: [{ type: "text", text: mcq[2], locator }] };
        current.options.push(option);
        continue;
      }
      const explicitLabel = /^Q(?:uestion)?\s*\d/i.test(text);
      const inferredLabel = (section || !readingInstructions) && /^\d+(?:[.)](?:\s|$)|\s*\()/.test(text);
      const scanned = page.method === "ocr";
      const labelText = scanned ? text.replace(/^(\d+)\.\s+(?=\([a-z]\))/i, (_, number) => number + " ".repeat(_.length - number.length))
        .replace(/^(\d+),(?=\s+[A-Z])/, "$1.") : text;
      const candidate = explicitLabel || inferredLabel || (scanned && labelText !== text)
        ? labelPattern.exec(labelText) : null;
      // OCR drops indentation and table geometry. Accept bare roots only near a
      // page heading and in sequence, and retain other lines as content for review.
      const numberedSubpart = candidate && /^\s*\(a\)/i.test(candidate[2]);
      const scannedRoot = candidate && Number(candidate[1]) <= 30
        && (numberedSubpart || (!readingInstructions && (lineIndex < 4 || (lineIndex < 9 && candidate[3]?.length >= 45))))
        && Number(candidate[1]) === (root ? Number(root) + 1 : 1);
      const absolute = !scanned || explicitLabel || scannedRoot ? candidate : null;
      const relativeCandidate = !absolute && root ? relativePattern.exec(text) : null;
      const nextPart = firstPart && /^\d+\(([a-z])\)$/.exec(firstPart)?.[1];
      const scannedSubpart = nextPart && relativeCandidate
        && relativeCandidate[1].trim().toLowerCase() === "(" + String.fromCharCode(nextPart.charCodeAt(0) + 1) + ")";
      const relative = !scanned || scannedSubpart ? relativeCandidate : null;
      if (absolute || relative) {
        readingInstructions = false;
        if (relative || (absolute && !/^Q/i.test(text))) ambiguities.push({ code: "inferred-label", page: page.page });
        const suffix = absolute ? absolute[2] : relative[1];
        if (absolute) {
          root = absolute[1];
          firstPart = null;
        }
        let label = identifier(root, suffix);
        if (relative && /^\((?:ii|iii|iv|vi|vii|viii|ix|x|i)\)$/.test(suffix.trim()) && firstPart) {
          label = firstPart + suffix.trim();
        }
        if (label.split("(").length === 2) firstPart = label;
        const raw = (absolute ? absolute[3] : relative[2]) ?? "";
        const marks = marksPattern.exec(raw);
        const parent = label.includes("(") ? label.slice(0, label.lastIndexOf("(")) : null;
        if (scanned && absolute && parent === root) {
          questions.push({ label: root, printedLabel: null, parent: null, confidence: "needs-review",
            ordinal: questions.length + 1, locator, section: section?.text ?? null,
            scenarioId: scenario?.id ?? null, marksHalf: null, blocks: [], options: [] });
        }
        if (sparseAnswer && parent) {
          for (let end = label.indexOf("("); end >= 0 && end < label.lastIndexOf("(") + 1; end = label.indexOf("(",end+1)) {
            const ancestor = label.slice(0,end);
            if (questions.some(q=>q.label===ancestor)) continue;
            questions.push({label:ancestor,printedLabel:null,parent:ancestor.includes("(")?ancestor.slice(0,ancestor.lastIndexOf("(")):null,
              ordinal:questions.length+1,locator,section:section?.text ?? null,scenarioId:null,marksHalf:null,blocks:[],options:[],confidence:"inferred"});
          }
        }
        current = { label, printedLabel: absolute ? text.slice(0, text.length - raw.length).trim() : suffix.trim(),
          parent, confidence: page.method === "ocr" || relative ? "needs-review" : "text-derived", ordinal: questions.length + 1, locator, section: section?.text ?? null, scenarioId: scenario?.id ?? null,
          marksHalf: marks ? Number(marks[1] ?? marks[2]) * 2 : null, blocks: [], options: [] };
        questions.push(current);
        option = null;
        if (raw) current.blocks.push({ type: "text", text: raw, locator });
        continue;
      }
      const markLine = current && marksPattern.exec(text);
      if (markLine && markLine[0] === text) {
        const value = Number(markLine[1] ?? markLine[2]) * 2;
        if (current.marksHalf !== null && current.marksHalf !== value) {
          ambiguities.push({ code: "conflicting-marks", label: current.label, page: page.page });
        }
        current.marksHalf = value;
      }
      const block = { type: /^[*†‡]/.test(text) ? "footnote" : /[^=]=[^=]/.test(text) ? "formula" : "text", text, locator };
      if (/^OR$/i.test(text)) {
        block.type = "choice-marker";
        ambiguities.push({ code: "choice-boundary", page: page.page });
        option = null;
      }
      (option ? option.blocks : current ? current.blocks : scenario ? scenario.blocks : instructions).push(block);
    }
  }
  return { sections, instructions, scenarios, questions, ambiguities };
}

export function matchAnswers(paper, answers, source) {
  const counts = new Map();
  for (const answer of answers.questions) counts.set(answer.label, (counts.get(answer.label) ?? 0) + 1);
  return paper.questions.flatMap(question => {
    const answer = counts.get(question.label) === 1 && answers.questions.find(item => item.label === question.label);
    return answer ? [{ question: question.label, source, locator: answer.locator, blocks: answer.blocks, options: answer.options }] : [];
  });
}

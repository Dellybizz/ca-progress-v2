function numbers(blocks, options = [], marks = null) {
  const content = blocks.concat(options.flatMap(option => option.blocks)).map(block => block.text ?? block.rows);
  return [...JSON.stringify([content, marks]).matchAll(/\d+(?:[,.\/–-]\d+)*/g)].map(match => match[0]).join("|");
}

export function validateExtraction(data, { expectedPages, selectedPages, expectedQuestionLabels, expectedMarksHalf, requireAnswers = false, baseline } = {}) {
  const issues = [];
  const add = (code, key, blocking = false) => issues.push({ id: `${code}:${key}`, code, key, blocking });
  const labels = new Map();
  const questions = data.paper.questions;
  const answers = data.mappings;
  if (!questions.length) add("missing-questions", "paper", true);
  const pageSet = new Set(data.pages.map(page => page.page));
  const expected = new Set(selectedPages ?? Array.from({length:expectedPages}, (_, index) => index + 1));
  for (const page of expected) if (!pageSet.has(page)) add("missing-page", page, true);
  if (pageSet.size !== data.pages.length || [...pageSet].some(page => !expected.has(page))) {
    add("invalid-pages", "paper", true);
  }
  for (const page of data.pages) {
    if (page.method === "ocr") add("ocr-review", page.page);
    if (page.method === "edge-native") add("edge-layout-review", page.page);
    if (!page.lines.length) add("blank-extraction", page.page, Boolean(selectedPages) || page.method === "edge-no-text");
  }
  for (const question of questions) {
    if (labels.has(question.label)) add("duplicate-number", question.label, true);
    labels.set(question.label, question);
    if (!pageSet.has(question.locator.page)) add("invalid-locator", question.label, true);
    if (question.options.length && (question.options.length < 2 || new Set(question.options.map(option => option.label)).size !== question.options.length)) {
      add("invalid-options", question.label, true);
    }
    if (requireAnswers && !answers.some(answer => answer.question === question.label)) add("missing-answer", question.label);
    if (question.marksHalf !== null && (!Number.isSafeInteger(question.marksHalf) || question.marksHalf < 0)) {
      add("invalid-marks", question.label, true);
    }
    const old = baseline?.paper.questions.find(item => item.label === question.label);
    if (old && numbers(old.blocks, old.options, old.marksHalf) !== numbers(question.blocks, question.options, question.marksHalf)) {
      add("numeric-change", question.label);
    }
  }
  const roots = questions.filter(question => question.parent === null);
  for (let index = 1; index < roots.length; index++) {
    if (+roots[index].label > +roots[index - 1].label + 1) add("question-number-gap", roots[index].label);
  }
  for (const label of expectedQuestionLabels ?? []) if (!labels.has(label)) add("missing-number", label, true);
  for (const question of questions) {
    if (question.parent && (!labels.has(question.parent) || !question.label.startsWith(question.parent + "(")
      || labels.get(question.parent).ordinal >= question.ordinal)) add("invalid-parent", question.label, true);
    const children = questions.filter(child => child.parent === question.label);
    if (children.length && question.marksHalf !== null && children.every(child => child.marksHalf !== null)
      && children.reduce((sum, child) => sum + child.marksHalf, 0) !== question.marksHalf) add("part-marks-total", question.label);
    if (question.scenarioId && !data.paper.scenarios.some(scenario => scenario.id === question.scenarioId)) {
      add("missing-scenario", question.label, true);
    }
  }
  if (expectedMarksHalf != null && (roots.some(question => question.marksHalf === null)
    || roots.reduce((sum, question) => sum + (question.marksHalf ?? 0), 0) !== expectedMarksHalf)) add("paper-marks-total", "paper");
  for (const scenario of data.paper.scenarios) {
    const old = baseline?.paper.scenarios.find(item => item.id === scenario.id);
    if (old && numbers(old.blocks) !== numbers(scenario.blocks)) add("numeric-change", scenario.id);
    if (!scenario.blocks.length || !questions.some(question => question.scenarioId === scenario.id)) add("incomplete-scenario", scenario.id);
  }
  const blocks = [...data.paper.instructions, ...data.paper.scenarios.flatMap(scenario => scenario.blocks),
    ...questions.flatMap(question => [...question.blocks, ...question.options.flatMap(option => option.blocks)])];
  for (const [index, block] of blocks.entries()) {
    if (block.type === "table" && (!block.rows?.length || !block.rows[0]?.length
      || block.rows.some(row => !Array.isArray(row) || row.length !== block.rows[0].length || row.some(cell => cell === null)))) {
      add("broken-table", index);
    }
  }
  data.paper.ambiguities.forEach((issue, index) => add(issue.code, `${issue.page}:${index}`));
  return issues;
}

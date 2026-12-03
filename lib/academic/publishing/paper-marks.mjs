/** Question-internal groups retain the existing equal-mark one-of rule. */
export function paperMarks(items, choices = []) {
  function questionMarks(item) {
    const byParent = new Map();
    for (const part of item.parts ?? []) {
      const key = part.parentKey ?? null;
      const siblings = byParent.get(key) ?? [];
      siblings.push(part);
      byParent.set(key, siblings);
    }
    function subtotal(parts) {
      const result = { offered: 0, compulsory: 0, attemptable: 0 };
      const groups = new Map();
      for (const part of parts) {
        const children = byParent.get(part.key);
        const value = children ? subtotal(children) : {
          offered: part.marksHalf,
          compulsory: part.marksHalf,
          attemptable: part.marksHalf,
        };
        if (!value || !Number.isSafeInteger(value.attemptable) || value.attemptable < 0
          || (part.marksHalf != null && part.marksHalf !== value.attemptable)) return null;
        result.offered += value.offered;
        if (!part.choiceGroup) {
          result.compulsory += value.compulsory;
          result.attemptable += value.attemptable;
          continue;
        }
        const previous = groups.get(part.choiceGroup);
        if (previous && previous.marks !== value.attemptable) return null;
        groups.set(part.choiceGroup, { marks: value.attemptable, count: (previous?.count ?? 0) + 1 });
      }
      for (const { marks, count } of groups.values()) {
        if (count < 2) return null;
        result.attemptable += marks;
      }
      return result;
    }
    const root = byParent.get(null);
    if (root?.length !== 1) return null;
    const result = subtotal(root);
    return result?.attemptable === item.marksHalf ? result : null;
  }
  const questions = items.map(questionMarks);
  if (questions.some(value => !value)) return null;
  if (!Array.isArray(choices) || choices.length > items.length) {
    throw Error("Invalid paper choice groups");
  }
  const byLabel = new Map(items.map((item, index) => [item.label, questions[index]]));
  const selectedLabels = new Set();
  let optionalMaximum = 0;
  for (const [index, choice] of choices.entries()) {
    const { labels, choose } = choice ?? {};
    const group = `Paper choice group ${index + 1}`;
    if (!Array.isArray(labels) || labels.length > items.length || !Number.isSafeInteger(choose)
      || choose < 1 || choose >= labels.length) {
      throw Error(`${group} requires a selection count between 1 and its number of questions minus 1`);
    }
    const maxima = labels.map(label => {
      if (typeof label !== "string" || !byLabel.has(label)) throw Error(`${group} contains an unknown question label`);
      if (selectedLabels.has(label)) throw Error(`${group} repeats question ${label} in the paper choice rules`);
      selectedLabels.add(label);
      return byLabel.get(label).attemptable;
    });
    maxima.sort((left, right) => right - left);
    optionalMaximum += maxima.slice(0, choose).reduce((sum, value) => sum + value, 0);
  }
  const totals = { offered: 0, compulsory: 0, attemptable: optionalMaximum };
  for (const [index, value] of questions.entries()) {
    totals.offered += value.offered;
    if (!selectedLabels.has(items[index].label)) {
      totals.compulsory += value.compulsory;
      totals.attemptable += value.attemptable;
    }
  }
  return totals;
}

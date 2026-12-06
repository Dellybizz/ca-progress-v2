import { choosePaper } from "./paper-builder.mjs";

export function chooseWeightedPaper(candidates, edges, marksHalf, chapters, targets, seed) {
  let state = seed | 0;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return ((state >>> 0) + 1) / 4294967297;
  }

  const sources = Object.entries(targets);
  let best = [];
  let bestDistance = Infinity;
  for (let trial = 0; trial < 8; trial++) {
    const ordered = [...candidates].sort((a, b) => a.id.localeCompare(b.id)).map(item => {
      const target = targets[item.sourceType] ?? 0;
      const priority = Math.max(0, Math.min(100, Number(item.priorityScore) || 0));
      return { item, rank: -Math.log(random()) / ((1 + target / 25) * (1 + priority / 100)) };
    }).sort((a, b) => a.rank - b.rank).map(({ item }) => item);
    const paper = choosePaper(ordered, edges, { count: null, marksHalf }, chapters);
    if (!paper.length) return [];
    const distance = sources.reduce((sum, [source, percent]) => {
      const selected = paper.reduce((total, item) => total + (item.sourceType === source ? item.marksHalf : 0), 0);
      return sum + Math.abs(selected / marksHalf * 100 - percent);
    }, 0);
    if (distance < bestDistance) {
      best = paper;
      bestDistance = distance;
    }
    if (distance === 0) break;
  }
  return best;
}

export type MarkingPart = {
 label: string;
 choice: string;
 rubric: {marks:number}[];
};

export function scoreSelfMarks(parts: MarkingPart[], input: unknown) {
 if (!Array.isArray(input) || input.length !== parts.length) return null;
 const groups = new Set<string>();
 let earned = 0, maximum = 0;
 for (const [index, part] of parts.entries()) {
  const awards: unknown = input[index];
  if (awards === null && part.choice) continue;
  if (!Array.isArray(awards) || awards.length !== part.rubric.length || groups.has(part.choice)) return null;
  if (part.choice) groups.add(part.choice);
  for (const [step, criterion] of part.rubric.entries()) {
   const mark: unknown = awards[step];
   if (typeof mark !== 'number' || !Number.isSafeInteger(mark) || mark < 0 || mark > criterion.marks * 2) return null;
   earned += mark;
   maximum += criterion.marks * 2;
  }
 }
 if (parts.some(part => part.choice && !groups.has(part.choice))) return null;
 return {earned, maximum};
}

export function reviewUnlocked(submitted: boolean, mode: string, locked: string[], questionId: string) {
 return submitted || (mode === 'practice' && locked.includes(questionId));
}

export const unifiedPracticePolicy: Readonly<{version:number;chapterMarksHalf:number;chapterMinutes:number;customMarksMin:number;customMarksMax:number;customMinutesMin:number;customMinutesMax:number;maxChapters:number}>;
export function parseUnifiedPractice(raw:unknown): {
  requestId:string;type:"full"|"chapter"|"custom";level:"foundation"|"intermediate"|"final";
  paper:string;chapters:string[];marksHalf:number|null;durationMinutes:number|null;
};

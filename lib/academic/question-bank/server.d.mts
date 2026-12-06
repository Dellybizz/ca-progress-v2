export type AcademicAlign = 'start' | 'center' | 'end';
export type AcademicRun = {type:'text'; text:string; marks?:('bold'|'italic'|'underline'|'strike'|'subscript'|'superscript'|'code')[]}
  | {type:'break'} | {type:'math'; latex:string};
export type AcademicCell = string | {
  text?:string; runs?:AcademicRun[]; colSpan?:number; rowSpan?:number; align?:AcademicAlign; indent?:number;
  scope?:'row'|'col'|'rowgroup'|'colgroup'; rule?:'single'|'double';
};
export type AcademicBlock = {
  type:string; text?:string; runs?:AcademicRun[]; latex?:string; display?:boolean; rows?:AcademicCell[][]; caption?:string;
  assetId?:string; alt?:string; src?:string; width?:number; height?:number; level?:number; label?:string;
  layout?:{indent?:number; spaceBefore?:number; spaceAfter?:number; align?:AcademicAlign};
};
export type AcademicPart = {
  key: string; label: string; marksHalf: number | null; choiceGroup: string | null;
  blocks: AcademicBlock[]; scenario: AcademicBlock[] | null; children: AcademicPart[];
  options: {key: string; label: string; blocks: AcademicBlock[]}[];
};
export type AcademicQuestion = {
  id: string; revision: number; title: string; level: string; subject: string; chapter: string;
  schemaVersion?: 2 | 3 | null; difficultyScore?:number|null; estimatedMinutes?:number|null; timeLengthinessScore?:number|null; marksHalf: number | null; parts: AcademicPart[];
  occurrences: {id: string; originalNumber: string; page: number; attemptId: string | null; sourceType: string}[];
};
export function getQuestionBankContext(): Promise<{ bank: {
  getQuestion(id: string, revision: number): Promise<AcademicQuestion | null>;
}; actor: unknown }>;

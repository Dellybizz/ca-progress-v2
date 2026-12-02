export type AcademicBlock = { type: string; text?: string; latex?: string; rows?: string[][]; caption?: string; assetId?: string; alt?: string };
export type AcademicPart = {
  key: string; label: string; marksHalf: number | null; choiceGroup: string | null;
  blocks: AcademicBlock[]; scenario: AcademicBlock[] | null; children: AcademicPart[];
  options: {key: string; label: string; blocks: AcademicBlock[]}[];
};
export type AcademicQuestion = {
  id: string; revision: number; title: string; level: string; subject: string; chapter: string;
  marksHalf: number | null; parts: AcademicPart[];
  occurrences: {id: string; originalNumber: string; page: number; attemptId: string | null; sourceType: string}[];
};
export function getQuestionBankContext(): Promise<{ bank: {
  getQuestion(id: string, revision: number): Promise<AcademicQuestion | null>;
}; actor: unknown }>;

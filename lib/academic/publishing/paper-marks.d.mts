export function paperMarks(items: {
  label?: string;
  marksHalf: number;
  parts: {key: string; parentKey?: string | null; choiceGroup?: string | null; marksHalf?: number | null}[];
}[], choices?: {labels: string[]; choose: number}[]): {offered: number; compulsory: number; attemptable: number} | null;

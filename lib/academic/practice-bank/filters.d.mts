export const scopes: readonly ["course","scheme","group","paper","module","chapter","unit","topic","concept"];
export const filterOptions: Record<string, readonly string[]>;
export function parseFilters(query: Record<string,string|string[]|undefined>): {
  [K in typeof scopes[number]]: string;
} & {
  category:string; q: string; attempt: string; target: string; series: number | null; minMarks: number | null; maxMarks: number | null;
  repeats: number | null; page: number; order: string; seed: number; bookmarked: boolean; due: boolean;
  difficulty: string; priority: string; applicability: string; answer: string; activity: string; revisionStatus: string; source: string[]; format: string[];
};

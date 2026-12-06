import type { D1DatabaseLike } from "@/lib/data/d1/client";
import type { parseFilters } from "./filters.mjs";
export type Filters = ReturnType<typeof parseFilters>;
export type Result = {
  id: string; revision: number; title: string; chapter: string; subject: string; format: string; marksHalf: number | null;
  occurrenceId: string | null; originalNumber: string | null; sourceMonth: string | null; sourceType: string | null;
  seriesNumber: number | null; seriesLabel: string | null; applicability: string; difficulty: string | null;
  priority: string | null; repeatCount: number; preview: string | null; answer: string; bookmarked: number;
};
export type Facets = {
  nodes: { id: string; label: string; path: string[]; kind: string; groupLabel: string }[];
  attempts: { id: string; schemeId: string; month: string; profileKey: string | null }[];
  series: { paperId: string; attemptId: string; number: number }[];
};
export function createPracticeBank(options: { db: D1DatabaseLike }): {
  facets(): Promise<Facets>;
  examinationCandidates(filters: Filters, level:string, objective:boolean):Promise<(Result & {marksHalf:number;answerId:string;paperId:string|null;priorityScore:number|null})[]>;
  examinationVariants(candidates:{id:string;revision:number}[]):Promise<[string,string][]>;
  search(filters: Filters, userId?: string | null): Promise<{ count: number; eligibleCount:number; page: number; pageCount: number; questions: Result[]; paperCounts: Record<string,number> }>;
  createSession(userId: string, filters: Filters, count: number, requestKey: string): Promise<string | null>;
  session(userId: string, id: string): Promise<{ id: string; target: string | null; questions: { id: string; revision: number; title: string; ordinal: number }[] } | null>;
  latestOpenSession(userId:string):Promise<{id:string;ordinal:number|null}|null>;
  categoryCounts(filters:Filters,userId?:string|null):Promise<Record<string,number>>;
};

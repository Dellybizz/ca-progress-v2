import type { D1DatabaseLike } from "@/lib/data/d1/client";
export type PracticeEvidenceRow={itemId:string;questionId:string;revision:number;sessionId:string;ordinal:number;title:string;subject:string;chapter:string;noteId:string|null;difficulty:string|null;concepts:string[]};
export type PracticeReport={
  totals:{viewed:number;completed:number;submitted:number;evaluated:number;accuracy:number|null;first:number|null;repeat:number|null;
    self:number;typed:number;handwritten:number;revealed:number;reviewed:number;activeMs:number;mastered:number};
  breakdown:[number,number,number];trend:{week:number;correct:number;total:number}[];
  groups:{subject:string;chapter:string;completed:number;correct:number;evaluated:number;due:number}[];
  mistakes:(PracticeEvidenceRow&{corrected:boolean;objective:number;self:number})[];
  revisions:(PracticeEvidenceRow&{dueAt:number;when:"overdue"|"today"|"upcoming";manual:boolean})[];
  intervalDays:number[];
};
export function readPracticeReport(db:D1DatabaseLike,owner:string,options?:{now?:number;timezone?:string;target?:string|null}):Promise<PracticeReport>;

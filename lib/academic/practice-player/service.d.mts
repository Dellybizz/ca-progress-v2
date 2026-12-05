import type { D1DatabaseLike } from "@/lib/data/d1/client";
import type { AcademicBlock, AcademicQuestion } from "@/lib/academic/question-bank/server.mjs";
export type PlayerItem = {
  id:string; ordinal:number; questionId:string; revision:number; occurrenceId:string|null; selections:Record<string,string>;
  done:number|null; skipped:number|null; noteId:string|null; submitted:number; revealed:number;
};
export type PlayerModel = {
  session:{id:string;state:string;targetAttemptId:string|null;currentOrdinal:number|null;timerStartedMs:number|null;elapsedMs:number};
  items:Pick<PlayerItem,"ordinal"|"done"|"skipped"|"submitted"|"revealed">[];
  item:PlayerItem; question:AcademicQuestion|null;
  instructions:string[];
  attachments:{id:string;title:string;mimeType:string}[];
  activity:{viewed:number;evaluated:number;assessed:number;revisionRequested:number};
};
export type PracticeSessionView = {
  session:PlayerModel["session"];items:PlayerModel["items"];ordinal:number;
  entries:{data:Omit<PlayerModel,"session"|"items">;bookmarked:boolean}[];
};
export type AssessmentRating = "fully_correct"|"mostly_correct"|"partially_correct"|"incorrect";
export type SelfAssessment = { rating:AssessmentRating|null;marksHalf:number|null;confidence:number|null };
export type SolutionStatus = "locked"|"outdated"|"unavailable";
export type PracticeAnswer = {
  id:string;
  blocks:AcademicBlock[];keys:{partKey:string;optionKey:string}[];
  rubric:{partKey:string;criterion:string;marksHalf:number;ordinal:number}[];
  origin:"official"|"official-reference"|"ca-progress";
  version:number;coverage:"partial"|"complete"|null;referenceOnly:boolean;
  reference:{href:string;page:number;documentVersion:number}|null;
};
export function createPracticePlayer(options:{db:D1DatabaseLike;now?:()=>number}):{
  read(owner:string,sessionId:string,ordinal?:number|null):Promise<PlayerModel|null>;
  readSession(owner:string,sessionId:string,ordinal?:number|null):Promise<PracticeSessionView|null>;
  command(owner:string,sessionId:string,ordinal:number,input:Record<string,unknown>):Promise<{
    answer?:PracticeAnswer;solutionStatus?:SolutionStatus;assessment?:SelfAssessment|null;revisionRequested?:boolean;
  }>;
};

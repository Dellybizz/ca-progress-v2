import type { D1DatabaseLike } from "@/lib/data/d1/client";
import type { AcademicBlock, AcademicQuestion } from "@/lib/academic/question-bank/server.mjs";
export type PlayerItem = {
  id:string; ordinal:number; questionId:string; revision:number; occurrenceId:string|null; selections:Record<string,string>;
  done:number|null; skipped:number|null; noteId:string|null; submitted:number; revealed:number;
};
export type PlayerModel = {
  session:{id:string;state:string;currentOrdinal:number|null;timerStartedMs:number|null;elapsedMs:number};
  items:Pick<PlayerItem,"ordinal"|"done"|"skipped"|"submitted"|"revealed">[];
  item:PlayerItem; question:AcademicQuestion|null;
  instructions:string[];
  attachments:{id:string;title:string;mimeType:string}[];
};
export type PracticeAnswer = { blocks:AcademicBlock[];keys:{partKey:string;optionKey:string}[];referenceOnly:boolean };
export function createPracticePlayer(options:{db:D1DatabaseLike;now?:()=>number}):{
  read(owner:string,sessionId:string,ordinal?:number|null):Promise<PlayerModel|null>;
  command(owner:string,sessionId:string,ordinal:number,input:Record<string,unknown>):Promise<{answer?:PracticeAnswer}>;
};

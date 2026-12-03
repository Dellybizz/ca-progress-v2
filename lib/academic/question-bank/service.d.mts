import type { D1DatabaseLike } from "@/lib/data/d1/client";
import type { AcademicQuestion } from "./server.mjs";
export function createQuestionBank(options:{db:D1DatabaseLike}):{
  getPinnedExamAnswer(id:string,questionId:string,revision:number):Promise<unknown>;
  getQuestion(id:string,revision:number):Promise<AcademicQuestion|null>;
};

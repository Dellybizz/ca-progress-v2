import type { D1DatabaseLike } from "@/lib/data/d1/client";
import type { AcademicQuestion } from "./server.mjs";
export function createQuestionBank(options:{db:D1DatabaseLike}):{
  getQuestion(id:string,revision:number):Promise<AcademicQuestion|null>;
};

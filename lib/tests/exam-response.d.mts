import type { JSONContent } from "@tiptap/core";
import type { AcademicPart } from "@/lib/academic/question-bank/server.mjs";
export function examDocument(value:string):JSONContent|null;
export function encodeExamDocument(doc:JSONContent):string;
export function examWrittenParts(parts:AcademicPart[]):AcademicPart[];

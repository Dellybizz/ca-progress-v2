import type {D1DatabaseLike} from '@/lib/data/d1/client';
export function resolveAnswerReference(db:D1DatabaseLike,answer:{id:string;origin:string}|null):Promise<{
 answerId:string;answerVersion:number;documentId:string;documentVersion:number;fileId:string;sha256:string;page:number;
}|null>;

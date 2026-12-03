import type {D1DatabaseLike} from '@/lib/data/d1/client';
import type {ResourceR2Bucket} from '@/lib/resources/r2';

export function createDocumentRepository(options:{db:D1DatabaseLike;bucket:ResourceR2Bucket}):{
 retrieve(actor:null,id:string):Promise<{officialUrl:string}|{
  body:ReadableStream<Uint8Array>;size:number;sha256:string;filename:string;contentType:string;pageCount:number|null;revision:number;
 }>;
};

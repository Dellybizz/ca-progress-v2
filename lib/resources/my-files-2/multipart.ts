import 'server-only';
import {getHotD1Database} from '@/lib/data/d1/runtime';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {normalizeFilename} from '@/lib/resources/validation';

const PART_BYTES=5*1024*1024;
export class UploadLengthError extends Error{}

/** The reservation and completion continue to use CA's quota and inspection.
 * No public PUT URL is ever issued for the final object key. */
export async function storeDavMultipart(owner:string,uploadId:string,filename:string,mimeType:string,size:number,body:ReadableStream<Uint8Array>){
 const db=getHotD1Database(),bucket=getResourceR2Bucket();
 const key=`files/${owner}/${uploadId}/${normalizeFilename(filename)}`;
 const reserved=await db.prepare("UPDATE r2_upload_intents SET object_key=?1 WHERE id=?2 AND user_id=?3 AND status='issued' AND expected_size_bytes=?4").bind(key,uploadId,owner,size).run() as {meta?:{changes?:number};changes?:number};
 if((reserved.meta?.changes??reserved.changes)!==1)throw Error('Upload reservation changed.');
 let multipart:ReturnType<typeof bucket.resumeMultipartUpload>|undefined;
 const reader=body.getReader();
 try{
  const {uploadId:multipartId}=await bucket.createMultipartUpload(key,{httpMetadata:{contentType:mimeType}});
  multipart=bucket.resumeMultipartUpload(key,multipartId);
  const parts:{partNumber:number;etag:string}[]=[];
  let read=0,used=0,buffer=new Uint8Array(PART_BYTES);
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(read+value.length>size)throw new UploadLengthError('Upload exceeds declared length.');
   read+=value.length;
   let offset=0;
   while(offset<value.length){
    const count=Math.min(value.length-offset,buffer.length-used);
    buffer.set(value.subarray(offset,offset+count),used);offset+=count;used+=count;
    if(used===buffer.length){parts.push(await multipart.uploadPart(parts.length+1,buffer));buffer=new Uint8Array(PART_BYTES);used=0;}
   }
  }
  if(read!==size)throw new UploadLengthError('Upload does not match declared length.');
  if(used)parts.push(await multipart.uploadPart(parts.length+1,buffer.subarray(0,used)));
  await multipart.complete(parts);
 }catch(error){
  if(multipart)await multipart.abort().catch(()=>undefined);
  await db.prepare("UPDATE r2_upload_intents SET status='abandoned' WHERE id=?1 AND user_id=?2 AND status='issued'").bind(uploadId,owner).run().catch(()=>undefined);
  throw error;
 }finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
}

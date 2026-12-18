import {academicAnswerAccess,academicDocument,protectedDocument} from '@/lib/resources/academic-catalogue';
import {safeSource} from '@/lib/resources/material-rows';
import {createDocumentRepository} from '@/lib/academic/repository/service.mjs';
import {getAdminActor,getServerAppRole} from '@/lib/authorization/server';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {getCuratedResource,getCuratedRevisionFile} from '@/lib/resources/curated-service';
import {mediaRange} from '@/lib/resources/media-kind';
import {getD1RuntimeDatabase} from '@/lib/data/d1/client';
import {noOpenStrictTestSql} from '@/lib/academic/assessment/answer-embargo.mjs';
import {getResourceR2Bucket} from '@/lib/resources/r2';

export const dynamic = 'force-dynamic';
export async function GET(request: Request, {params}: {params: Promise<{id: string; kind: string}>}) {
  const {id, kind} = await params;
  const query = new URL(request.url).searchParams;
  const missing = () => new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
  if(query.get('repository')==='1'){
    if(query.has('download'))return new Response(null,{status:403,headers:{'Cache-Control':'private, no-store'}});
    if(kind!=='paper') return missing();
    const doc=await academicDocument(id);
    if(!doc||(protectedDocument(doc.kind)&&!await academicAnswerAccess()))return missing();
    if(doc.rights==='link-only'){
      const official=safeSource(doc.official);
      return official&&!query.has('download')?new Response(null,{status:302,headers:{Location:official,'Cache-Control':'private, no-store'}}):missing();
    }
    try{
      const file=await createDocumentRepository({db:getD1RuntimeDatabase(),bucket:getResourceR2Bucket()}).retrieve(null,id);
      if(!('body' in file))return missing();
      if(file.contentType!=='application/pdf'||(await academicDocument(id))?.generation!==doc.generation||
        (protectedDocument(doc.kind)&&!await academicAnswerAccess())){
        await file.body.cancel();
        return missing();
      }
      const filename=encodeURIComponent(file.filename).replace(/['()]/g,char=>'%'+char.charCodeAt(0).toString(16));
      return new Response(file.body,{headers:{
        'Content-Type':'application/pdf','Content-Length':String(file.size),'Cache-Control':'private, no-store',
        'Content-Security-Policy':'sandbox','X-Content-Type-Options':'nosniff',
        'Content-Disposition':`${query.get('download')==='1'?'attachment':'inline'}; filename*=UTF-8''${filename}`,
      }});
    }catch(error){
      if(error instanceof Error&&'status' in error&&error.status===404)return missing();
      return new Response(null,{status:503,headers:{'Cache-Control':'private, no-store'}});
    }
  }
  const revision = query.get('revision');
  const preview = query.get('draft') === '1' || revision !== null;
  if (!['paper', 'answer'].includes(kind) || (preview && !hasAdminCapability(await getServerAppRole(), 'resources.configure'))) {
    return new Response(null, {status: 404});
  }
  if(query.has('download')&&!preview)return new Response(null,{status:403,headers:{'Cache-Control':'private, no-store'}});
  if (kind === 'answer' && !preview) {
    const actor = await getAdminActor();
    if (actor && !await getD1RuntimeDatabase().prepare("SELECT 1 WHERE " + noOpenStrictTestSql).bind(actor.user.id).first()) {
      return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
    }
  }
  const row = revision === null ? await getCuratedResource(id, preview) : null;
  const key = revision === null ? (kind === 'answer' ? row?.answer_key : row?.paper_key)
    : await getCuratedRevisionFile(id, revision, kind === 'answer' ? 'answer' : 'paper');
  if (!key) return new Response(null, {status: 404});
  const bucket = getResourceR2Bucket();
  const info = await bucket.head?.(key);
  if (!info) return new Response(null, {status: 404});
  const range = mediaRange(request.headers.get('range'),info.size);
  const headers = new Headers({
    'Content-Type': 'application/pdf',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox",
    'Cache-Control': 'private, no-store',
  });
  if (!preview) {
    headers.set('Access-Control-Allow-Origin','*');
    headers.set('Access-Control-Expose-Headers','Accept-Ranges, Content-Length, Content-Range');
  }
  if (range === false) {
    headers.set('Content-Range', `bytes */${info.size}`);
    return new Response(null,{status:416,headers});
  }
  const file = await bucket.get(key,range ? {range} : undefined);
  if (!file) return new Response(null,{status:404});
  headers.set('Content-Length',String(range?.length ?? info.size));
  if(query.get('download')==='1') headers.set('Content-Disposition', `attachment; filename="CA-Progress-${kind}.pdf"`);
  if (range) headers.set('Content-Range',`bytes ${range.offset}-${range.offset+range.length-1}/${info.size}`);
  return new Response(file.body,{status:range ? 206 : 200,headers});
}

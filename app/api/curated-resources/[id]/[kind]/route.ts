import {getServerAppRole} from '@/lib/authorization/server';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {getCuratedResource} from '@/lib/resources/curated-service';
import {mediaRange} from '@/lib/resources/media-kind';
import {getResourceR2Bucket} from '@/lib/resources/r2';

export const dynamic = 'force-dynamic';
export async function GET(request: Request, {params}: {params: Promise<{id: string; kind: string}>}) {
  const {id, kind} = await params;
  const preview = new URL(request.url).searchParams.get('draft') === '1';
  if (!['paper', 'answer'].includes(kind) || (preview && !hasAdminCapability(await getServerAppRole(), 'resources.configure'))) {
    return new Response(null, {status: 404});
  }
  const row = await getCuratedResource(id, preview);
  const key = kind === 'answer' ? row?.answer_key : row?.paper_key;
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
  if (range) headers.set('Content-Range',`bytes ${range.offset}-${range.offset+range.length-1}/${info.size}`);
  return new Response(file.body,{status:range ? 206 : 200,headers});
}

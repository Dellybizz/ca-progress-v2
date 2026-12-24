import {getPublishedVideo} from '@/lib/resources/published-videos';
import {isFileOwner} from '@/lib/resources/viewer-permissions';
import {fileDisposition} from '@/lib/resources/file-disposition';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {wordPreviewFormat,isSpreadsheetMime,mediaKind,mediaRange,WORD_PREVIEW_MAX_BYTES} from '@/lib/resources/media-kind';
import {getHotD1Database} from '@/lib/data/d1/runtime';
import {versionStorage} from '@/lib/resources/lifecycle';
import {isWorkspaceTrashed} from '@/lib/resources/workspace';
import {touchStorageFile} from "@/lib/billing/storage-cleanup.mjs";
import {getD1RuntimeDatabase} from "@/lib/data/d1/client";
import { NextResponse } from "next/server";
import { optionalUser } from "@/lib/auth/server";
import { createR2PresignedUrl } from "@/lib/resources/r2-presign";
import { RESOURCE_R2_STORAGE_BUCKET } from "@/lib/resources/r2";
import { createD1ServerClient } from "@/lib/data/d1/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const identity = await optionalUser();
  if (!identity) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  const { id } = await params;
  if(await isWorkspaceTrashed("upload",id))return NextResponse.json({error:"Resource not found."},{status:404});
  const client = await createD1ServerClient();
  const response = await client.from("uploaded_resources")
    .select("id,owner_user_id,visibility,moderation_status,storage_bucket,storage_path,original_filename,mime_type,size_bytes")
    .eq("id", id).maybeSingle();
  if (response.error || !response.data) return NextResponse.json({ error: "Resource not found or access denied." }, { status: 404 });
  const row = response.data;
  const query=new URL(request.url).searchParams;
  const publication=query.get('publication')==='1'?await getPublishedVideo(id):null;
  if(query.get('publication')==='1'&&(!publication||query.get('preview')!=='1'||query.get('revision')!==publication.source_hash||query.has('download')||query.has('external')))return NextResponse.json({error:'Published video unavailable.'},{status:404,headers:{'Cache-Control':'private, no-store'}});
  const allowed = row.owner_user_id === identity.id || (row.visibility === "shared" && row.moderation_status === "approved");
  if (!allowed) return NextResponse.json({ error: "Resource not found or access denied." }, { status: 404 });
  if(!publication&&row.owner_user_id===identity.id){const version=await versionStorage(id,identity.id);if(version)Object.assign(row,version);}
  const inspected=await getHotD1Database().prepare('SELECT state,source_etag,content_sha256 FROM resource_inspections WHERE source_key=?1 AND owner_user_id=?2 LIMIT 1').bind(row.storage_path,row.owner_user_id).first<{state:string;source_etag?:string;content_sha256?:string}>();
  if(inspected&&['quarantined','failed'].includes(inspected.state))return NextResponse.json({error:'This file did not pass inspection.'},{status:423,headers:{'Cache-Control':'private, no-store'}});
  if((!inspected&&(String(row.storage_path).startsWith('files/')||String(row.storage_path).includes('/copies/')))||inspected&&['queued','processing'].includes(inspected.state))return NextResponse.json({error:'This file is still being checked. Retry shortly.'},{status:425,headers:{'Cache-Control':'private, no-store','Retry-After':'5'}});
  if (row.storage_bucket !== RESOURCE_R2_STORAGE_BUCKET) return NextResponse.json({ error: "This legacy resource is not stored in Cloudflare R2." }, { status: 409 });
  try {
    // Viewing uses the authenticated inline stream; only owners may obtain a signed original or external download.
    if(!isFileOwner(row.owner_user_id,identity.id)&&(query.get('preview')!=='1'||query.has('download')||query.has('external')))return NextResponse.json({error:'Only the file owner can download or open the original externally.'},{status:403,headers:{'Cache-Control':'private, no-store'}});
    const revision=query.get('revision');
    if(publication&&(publication.source_key!==row.storage_path||publication.source_etag!==inspected?.source_etag)||revision&&revision!==inspected?.content_sha256)return NextResponse.json({error:'This file changed. Reopen it to view the current revision.'},{status:409,headers:{'Cache-Control':'private, no-store'}});
    if(revision&&query.get('preview')!=='1'){
      const head=await getResourceR2Bucket().head?.(row.storage_path);
      if(!head||head.httpEtag!==inspected?.source_etag)return NextResponse.json({error:'This file changed. Reopen it to view the current revision.'},{status:409,headers:{'Cache-Control':'private, no-store'}});
    }
    if(query.get('preview')==='1'){
      const kind=mediaKind(String(row.mime_type)),size=Number(row.size_bytes);
      const word=wordPreviewFormat(String(row.mime_type));
      if(word&&(!isFileOwner(row.owner_user_id,identity.id)||!inspected||!(inspected.state==='ready'||word!=='docx'&&inspected.state==='unsupported')||!revision||!inspected.source_etag||size>WORD_PREVIEW_MAX_BYTES)){
        return NextResponse.json({error:'A verified Word preview is unavailable.'},{status:403,headers:{'Cache-Control':'private, no-store'}});
      }
      const spreadsheet=isSpreadsheetMime(String(row.mime_type));
      if(spreadsheet&&(!inspected||!['ready','unsupported'].includes(inspected.state)||!revision||!inspected.source_etag||size>10*1024*1024))return NextResponse.json({error:'A verified spreadsheet preview is unavailable.'},{status:413,headers:{'Cache-Control':'private, no-store'}});
      if(kind==='other'&&!spreadsheet&&!word||kind==='pdf'&&size>50*1024*1024||kind==='image'&&size>10*1024*1024)return NextResponse.json({error:'Download this original to open it.'},{status:413});
      const range=mediaRange(request.headers.get('Range'),size);
      const headers={'Content-Type':String(row.mime_type),'Content-Disposition':fileDisposition(word?'attachment':'inline', row.original_filename),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes','Cross-Origin-Resource-Policy':'same-origin'};
      if(range===false)return new Response(null,{status:416,headers:{...headers,'Content-Range':`bytes */${size}`}});
      if(!await touchStorageFile(getD1RuntimeDatabase(),"resource",id,identity.id))return NextResponse.json({error:'File unavailable.'},{status:404});
      const object=await getResourceR2Bucket().get(row.storage_path,range?{range}:undefined);
      if(!object)return NextResponse.json({error:'File unavailable.'},{status:404});
      if(inspected?.source_etag&&object.httpEtag!==inspected.source_etag){await object.body.cancel();return NextResponse.json({error:'This file version changed. Reload its details.'},{status:409});}
      return new Response(object.body,{status:range?206:200,headers:{...headers,'Content-Length':String(range?range.length:size),...(range?{'Content-Range':`bytes ${range.offset}-${range.offset+range.length-1}/${size}`}:{})}});
    }
    const external = query.get("external") === "1";
    const download = query.get("download") === "1" || (external
      ? mediaKind(String(row.mime_type)) === 'other'
      : Number(row.size_bytes)>10*1024*1024);
    const signed = await createR2PresignedUrl({
      key: row.storage_path,
      method: "GET",
      expiresInSeconds: 120,
      responseContentDisposition: fileDisposition(download ? 'attachment' : 'inline', row.original_filename),
      responseContentType: String(row.mime_type || "application/octet-stream"),
    });
    if(!await touchStorageFile(getD1RuntimeDatabase(),"resource",id,identity.id))return NextResponse.json({error:"File cleanup is being confirmed."},{status:404});
    return NextResponse.redirect(signed.url, { status: 307, headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Signed R2 download is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}

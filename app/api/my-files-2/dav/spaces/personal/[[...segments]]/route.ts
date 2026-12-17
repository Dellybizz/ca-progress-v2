import { POST as issueUpload } from '@/app/api/resources/upload-url/route';
import { POST as completeUpload } from '@/app/api/resources/upload-complete/route';
import { MIME_BY_EXTENSION } from '@/lib/resources/validation';
import type { NextRequest } from 'next/server';
import { GET as readGraph, POST as createGraph, PATCH as updateGraph, DELETE as deleteGraph } from '@/app/api/my-files-2/graph/v1.0/[...segments]/route';
import { getStudentContext } from '@/lib/academic/student-context';
import { isFilesSameOrigin } from '@/lib/resources/my-files-2-oidc';
import { listWorkspace, mutateWorkspace, workspaceFolders, type WorkspaceFolder } from '@/lib/resources/workspace';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store' };
const unavailable = (status: number) => new Response(null, { status, headers });
const rootHref = '/dav/spaces/personal/';
const adapterPath = '/api/my-files-2' + rootHref;
const xmlCharacters: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const xml = (value: string | number) => String(value).replace(/[&<>"']/g, character => xmlCharacters[character]);

type Item = {
  href: string;
  id: string;
  name: string;
  folder: boolean;
  size?: number;
  revision?: number;
  modified?: string;
};

function properties(item: Item, owner: string) {
  const time = item.modified ? new Date(item.modified) : null;
  return `<d:response><d:href>${xml(item.href)}</d:href><d:propstat><d:prop>
    <d:displayname>${xml(item.name)}</d:displayname>
    <d:resourcetype>${item.folder ? '<d:collection/>' : ''}</d:resourcetype>
    <d:getcontentlength>${item.size ?? 0}</d:getcontentlength>
    ${Number.isFinite(time?.getTime()) ? `<d:getlastmodified>${time!.toUTCString()}</d:getlastmodified>` : ''}
    ${item.revision === undefined ? '' : `<d:getetag>&quot;${item.revision}&quot;</d:getetag>`}
    <oc:fileid>${xml(item.id)}</oc:fileid><oc:name>${xml(item.name)}</oc:name>
    <oc:owner-id>${xml(owner)}</oc:owner-id><oc:permissions/>
  </d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...headers, Allow: 'OPTIONS, GET, PROPFIND, MKCOL, MOVE, DELETE, PUT', DAV: '1' } });
}

function resolveFolder(folders: WorkspaceFolder[], segments: readonly string[]) {
  let parent: string | null = null;
  let item: Item = { href:rootHref,id:'personal',name:'Personal',folder:true };
  for (const segment of segments) {
    if (!segment.startsWith('d_')) return null;
    const folder = folders.find(entry=>entry.id===segment.slice(2) && entry.parent_id===parent);
    if (!folder) return null;
    parent = folder.id;
    item = { href:item.href+segment+'/',id:folder.id,name:folder.name,folder:true };
  }
  return { parent,item };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ segments?: string[] }> }) {
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) return unavailable(401);

  const owner = student.userId;
  const { segments = [] } = await params;
  if (segments.length > 64 || segments.some(segment => !/^[df]_[A-Za-z0-9_-]{1,128}$/.test(segment))) {
    return unavailable(404);
  }
  const propfind = request.headers.get('x-ca-files-propfind') === '1';
  const depth = request.headers.get('depth') ?? '0';
  if (propfind && depth !== '0' && depth !== '1') return unavailable(403);

  try {
    const folders = await workspaceFolders(owner);
    const leaf = segments.at(-1);
    const fileId = leaf?.startsWith('f_') ? leaf.slice(2) : undefined;
    const resolved = resolveFolder(folders,fileId ? segments.slice(0,-1) : segments);
    if (!resolved) return unavailable(404);
    const { parent } = resolved;
    let { item } = resolved;
    if (!propfind && !fileId) return unavailable(405);

    const children: Item[] = [];
    if (fileId || depth === '1') {
      let cursor: string | undefined;
      for (let pageIndex = 0; pageIndex < 10; pageIndex++) {
        const page = await listWorkspace(owner, student.subjectIds, {
          collection: 'my', view: 'folder', folder: parent ?? undefined,
          filesOnly: true, sort: 'name', direction: 'asc', limit: 96, cursor
        });
        for (const file of page.files) {
          if (!file.canManage || !file.key.startsWith('upload:') || !/^[A-Za-z0-9_-]{1,128}$/.test(file.id)) continue;
          const entry = {
            href: item.href + 'f_' + file.id, id: file.id, name: file.name, folder: false,
            size: file.size ?? undefined, revision: file.workspaceRevision, modified: file.modified
          };
          if (file.id === fileId) {
            if (!propfind) return readGraph(request, { params: Promise.resolve({ segments: ['drives', 'personal', 'items', file.id, 'content'] }) });
            item = entry;
            break;
          }
          if (!fileId) children.push(entry);
        }
        if (fileId && !item.folder) break;
        cursor = page.nextCursor ?? undefined;
        if (!cursor) break;
        if (pageIndex === 9) return unavailable(507);
      }
    }
    if (fileId && item.folder) return unavailable(404);

    if (item.folder && depth === '1') {
      children.unshift(...folders.filter(folder => folder.parent_id === parent && /^[A-Za-z0-9_-]{1,128}$/.test(folder.id))
        .map(folder => ({ href: item.href + 'd_' + folder.id + '/', id: folder.id, name: folder.name, folder: true })));
    }
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>
      <d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">
      ${[item, ...children].map(entry => properties(entry, owner)).join('')}
      </d:multistatus>`, { status: 207, headers: { ...headers, 'Content-Type': 'application/xml; charset=utf-8' } });
  } catch (cause) {
    if (cause instanceof Error && cause.message.includes('page expired')) return unavailable(409);
    return unavailable(503);
  }
}

const validName = (name: string) => name.length > 0 && name.length <= 120 &&
  name !== '.' && name !== '..' && !/[\/\\\u0000-\u001f]/.test(name);

export async function POST(request: NextRequest, { params }: { params: Promise<{ segments?: string[] }> }) {
  const operation = request.headers.get('x-ca-files-dav-write');
  if (!operation || !['MKCOL','MOVE','DELETE'].includes(operation)) return unavailable(405);
  if (!isFilesSameOrigin(request)) return unavailable(403);
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) return unavailable(401);

  const { segments = [] } = await params;
  const leaf = segments.at(-1);
  if (!leaf || segments.length>64 || !validName(leaf)) return unavailable(400);
  const folders = await workspaceFolders(student.userId);
  const sourceParent = resolveFolder(folders,segments.slice(0,-1));
  if (!sourceParent) return unavailable(404);

  const graphRequest = (method: string, value?: unknown) => new Request(request.url,{
    method,headers:new Headers(request.headers),
    ...(value!==undefined ? { body:JSON.stringify(value) } : {})
  }) as NextRequest;

  if (operation==='MKCOL') {
    if (folders.some(folder=>folder.parent_id===sourceParent.parent && folder.name===leaf)) return unavailable(405);
    const path = sourceParent.parent
      ? ['drives','personal','items',sourceParent.parent,'children'] : ['drives','personal','root','children'];
    const created = await createGraph(graphRequest('POST',{ name:leaf,folder:{} }),{params:Promise.resolve({segments:path})});
    if (!created.ok) return created;
    const item = await created.json() as { id:string };
    return new Response(null,{status:201,headers:{...headers,Location:sourceParent.item.href+'d_'+item.id+'/'}});
  }

  const lookup = new URL(request.url);
  const metadataHeaders = new Headers(request.headers);
  metadataHeaders.set('depth','0');
  metadataHeaders.set('x-ca-files-propfind','1');
  const metadata = await GET(new Request(lookup,{headers:metadataHeaders}) as NextRequest,{params:Promise.resolve({segments})});
  if (metadata.status!==207) return unavailable(metadata.status);
  const id = /^[df]_([A-Za-z0-9_-]{1,128})$/.exec(leaf)?.[1];
  if (!id) return unavailable(404);
  const path = { params:Promise.resolve({segments:['drives','personal','items',id]}) };
  if (operation==='DELETE') return deleteGraph(graphRequest('DELETE'),path);

  let destination: URL;
  try { destination = new URL(request.headers.get('destination') ?? '',lookup); }
  catch { return unavailable(400); }
  if (destination.origin!==lookup.origin || !destination.pathname.startsWith(adapterPath) ||
    destination.search || destination.hash) return unavailable(403);
  let targetSegments: string[];
  try { targetSegments=destination.pathname.slice(adapterPath.length).split('/').filter(Boolean).map(decodeURIComponent); }
  catch { return unavailable(400); }
  const targetName = targetSegments.at(-1);
  if (!targetName || !validName(targetName) || targetSegments.length>64) return unavailable(400);
  const targetParent = resolveFolder(folders,targetSegments.slice(0,-1));
  if (!targetParent) return unavailable(404);

  const moving = targetParent.parent!==sourceParent.parent;
  if (moving && targetName!==leaf) return unavailable(501);
  if (!moving && targetName===leaf) return unavailable(204);
  const updated = await updateGraph(graphRequest('PATCH',moving
    ? { parentReference:{ id:targetParent.parent??'root',driveId:'personal' } } : { name:targetName }),path);
  return updated.ok ? new Response(null,{status:201,headers:{...headers,Location:targetParent.item.href+leaf}}) : updated;
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ segments?:string[] }> }) {
  if (!isFilesSameOrigin(request)) return unavailable(403);
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) return unavailable(401);
  const { segments = [] } = await params;
  const filename = segments.at(-1);
  if (!filename || !validName(filename) || segments.length>64) return unavailable(400);
  if (/^[df]_[A-Za-z0-9_-]+$/.test(filename)) return unavailable(412);

  // The existing CA storage service owns quota, signing, inspection and completion.
  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size<=0) return unavailable(411);
  if (size>16*1024*1024) return unavailable(413);
  const extension = filename.split('.').at(-1)?.toLowerCase() ?? '';
  const types = MIME_BY_EXTENSION[extension];
  const suppliedType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const mimeType = !suppliedType || suppliedType === 'application/octet-stream' ? types?.[0] : suppliedType;
  if (!mimeType || !types?.includes(mimeType)) return unavailable(415);

  const owner = student.userId;
  const parent = resolveFolder(await workspaceFolders(owner),segments.slice(0,-1));
  if (!parent) return unavailable(404);
  const localRequest = (body: unknown) => new Request(request.url,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });

  try {
    const issued = await issueUpload(localRequest({filename,title:filename,mimeType,sizeBytes:size,visibility:'private'}));
    if (!issued.ok) return issued;
    const intent = await issued.json() as { uploadId:string; uploadUrl:string; headers:Record<string,string> };
    // A bounded single-PUT bridge for the native WebDAV uploader.
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength !== size) return unavailable(400);
    const uploaded = await fetch(intent.uploadUrl,{method:'PUT',headers:intent.headers,body:bytes,redirect:'error'});
    if (!uploaded.ok) return unavailable(502);
    const completed = await completeUpload(localRequest({uploadId:intent.uploadId}));
    if (!completed.ok) return completed;
    const result = await completed.json() as { id:string };
    if (parent.parent) {
      const placement = await mutateWorkspace(owner,{action:'move',keys:['upload:'+result.id],folderId:parent.parent});
      if (!placement.results?.[0]?.ok) {
        return Response.json({error:'File uploaded to My Files, but its destination folder became unavailable.'},{status:409,headers});
      }
    }
    return new Response(null,{status:201,headers:{...headers,Location:parent.item.href+'f_'+result.id}});
  } catch {
    return unavailable(503);
  }
}

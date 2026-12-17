import { POST as issueUpload } from '@/app/api/resources/upload-url/route';
import { POST as completeUpload } from '@/app/api/resources/upload-complete/route';
import { GET as readPreview } from '@/app/api/resources/[id]/preview/route';
import { fileActivity } from '@/lib/resources/lifecycle';
import { getHotD1Database } from '@/lib/data/d1/runtime';
import { storeDavMultipart, UploadLengthError } from './multipart';
import { MIME_BY_EXTENSION } from '@/lib/resources/validation';
import type { NextRequest } from 'next/server';
import { GET as readGraph, POST as createGraph, PATCH as updateGraph, DELETE as deleteGraph } from './graph';
import { getStudentContext } from '@/lib/academic/student-context';
import { isFilesSameOrigin } from '@/lib/resources/my-files-2-oidc';
import { listWorkspace, mutateWorkspace, workspaceFolders, type WorkspaceFolder } from '@/lib/resources/workspace';


const headers = { 'Cache-Control': 'private, no-store' };
const unavailable = (status: number) => new Response(null, { status, headers });
const rootHref = '/dav/spaces/personal/';
const xmlCharacters: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const xml = (value: string | number) => String(value).replace(/[&<>"']/g, character => xmlCharacters[character]);

function displayFileName(name:string,extension?:string){
 const ext=extension?.toLowerCase();
 return ext&&/^[a-z0-9]+$/.test(ext)&&!name.toLowerCase().endsWith('.'+ext)?name+'.'+ext:name;
}

type Item = {
  href: string;
  id: string;
  name: string;
  folder: boolean;
  size?: number;
  revision?: number;
  modified?: string;
  parent?:string;
  mime?:string;
  preview?:boolean;
  editable?:boolean;
  trashedAt?:string;
  originalPath?:string;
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
    <oc:owner-id>${xml(owner)}</oc:owner-id>
    <oc:file-parent>${xml(item.parent??'personal')}</oc:file-parent>
    <oc:permissions>${item.trashedAt?'D':item.folder?'DNVCK':item.editable?'DNV':'D'}</oc:permissions>
    ${item.mime?`<d:getcontenttype>${xml(item.mime)}</d:getcontenttype>`:''}
    <oc:has-preview>${item.preview?1:0}</oc:has-preview>
    ${item.trashedAt?`<oc:trashbin-original-filename>${xml(item.name)}</oc:trashbin-original-filename><oc:trashbin-original-location>${xml(item.originalPath??'/')}</oc:trashbin-original-location><oc:trashbin-delete-datetime>${xml(item.trashedAt)}</oc:trashbin-delete-datetime>`:''}
  </d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
}


/** OpenCloud also addresses resources by opaque file ID rather than full path. */
export async function resolveIdPath(id:string,tail:string[]){
 const student=await getStudentContext();
 if(student.mode!=='ready'||!student.userId||!(/^[A-Za-z0-9_-]{1,128}$/).test(id))return null;
 const folders=await workspaceFolders(student.userId);
 const prefix:string[]=[];const seen=new Set<string>();let parent:string|null=id;
 if(!folders.some(f=>f.id===id)){
  const file=await getHotD1Database().prepare("SELECT u.id,w.folder_id FROM uploaded_resources u LEFT JOIN resource_workspace_entries w ON w.entity_kind='upload' AND w.entity_id=u.id WHERE u.id=?1 AND u.owner_user_id=?2 AND w.trashed_at IS NULL").bind(id,student.userId).first<{id:string;folder_id:string|null}>();
  if(!file||tail.length)return null;prefix.unshift('f_'+id);parent=file.folder_id;
 }
 while(parent){if(seen.has(parent))return null;seen.add(parent);const f=folders.find(f=>f.id===parent);if(!f)return null;prefix.unshift('d_'+f.id);parent=f.parent_id;}
 return [...prefix,...tail];
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...headers, Allow: 'OPTIONS, GET, PROPFIND, MKCOL, MOVE, DELETE, PUT', DAV: '1' } });
}

function resolveFolder(folders: WorkspaceFolder[], segments: readonly string[]) {
  let parent: string | null = null;
  let item: Item = { href:rootHref,id:'personal',name:'Personal',folder:true };
  for (const segment of segments) {
    const candidates=folders.filter(entry=>entry.parent_id===parent&&(segment==='d_'+entry.id||segment===entry.name));
    if(candidates.length!==1)return null;
    const folder=candidates[0];
    parent = folder.id;
    item = { href:item.href+'d_'+folder.id+'/',id:folder.id,name:folder.name,folder:true };
  }
  return { parent,item };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ segments?: string[] }> }) {
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) return unavailable(401);

  const owner = student.userId;
  const { segments = [] } = await params;
  if (segments.length > 64 || segments.some(segment => !validName(segment))) {
    return unavailable(404);
  }
  const propfind = request.headers.get('x-ca-files-propfind') === '1';
  const depth = request.headers.get('depth') ?? '0';
  if (propfind && depth !== '0' && depth !== '1') return unavailable(403);

  try {
    const folders = await workspaceFolders(owner);
    const leaf = segments.at(-1);
    const folderMatch=resolveFolder(folders,segments);
    if(leaf?.startsWith('d_')&&!folderMatch)return unavailable(404);
    const fileId = leaf?.startsWith('f_') ? leaf.slice(2) : undefined;
    const fileName=leaf&&!folderMatch&&!fileId?leaf:undefined;
    const isFile=!!(fileId||fileName);
    const resolved = isFile?resolveFolder(folders,segments.slice(0,-1)):folderMatch;
    if (!resolved) return unavailable(404);
    const { parent } = resolved;
    let { item } = resolved;
    if (!propfind && !isFile) return unavailable(405);

    const children: Item[] = [];
    if (isFile || depth === '1') {
      let cursor: string | undefined;
      for (let pageIndex = 0; pageIndex < 10; pageIndex++) {
        const page = await listWorkspace(owner, student.subjectIds, {
          collection: 'my', view: 'folder', folder: parent ?? undefined,
          filesOnly: true, sort: 'name', direction: 'asc', limit: 96, cursor
        });
        for (const file of page.files) {
          if (!file.canManage || !file.key.startsWith('upload:') || !/^[A-Za-z0-9_-]{1,128}$/.test(file.id)) continue;
          const entry = {
            href: item.href + 'f_' + file.id, id: file.id, name: displayFileName(file.name,file.extension), folder: false,
            size: file.size ?? undefined, revision: file.workspaceRevision, modified: file.modified,
            parent:parent??'personal',mime:MIME_BY_EXTENSION[file.extension?.toLowerCase()]?.[0],preview: file.processingState==='ready' && (file.kind==='image'||file.thumbnailAvailable),editable:file.visibility==='private'
          };
          if (file.id === fileId || (fileName!==undefined&&displayFileName(file.name,file.extension)===fileName)) {
            if (!propfind && new URL(request.url).searchParams.get('preview')==='1')return readPreview(request,{params:Promise.resolve({id:file.id})});
            if (!propfind) return readGraph(request, { params: Promise.resolve({ segments: ['drives', 'personal', 'items', file.id, 'content'] }) });
            item = entry;
            break;
          }
          if (!isFile) children.push(entry);
        }
        if (isFile && !item.folder) break;
        cursor = page.nextCursor ?? undefined;
        if (!cursor) break;
        if (pageIndex === 9) return unavailable(507);
      }
    }
    if (isFile && item.folder) return unavailable(404);

    if (item.folder && depth === '1') {
      children.unshift(...folders.filter(folder => folder.parent_id === parent && /^[A-Za-z0-9_-]{1,128}$/.test(folder.id))
        .map(folder => ({ href: item.href + 'd_' + folder.id + '/', id: folder.id, name: folder.name, folder: true,parent:parent??'personal' })));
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
  const destinationRoot='/api/my-files-2/dav/spaces/';
  if (destination.origin!==lookup.origin || !destination.pathname.startsWith(destinationRoot) ||
    destination.search || destination.hash) return unavailable(403);
  let targetSegments: string[];
  try {
   const [base,...rest]=destination.pathname.slice(destinationRoot.length).split('/').filter(Boolean).map(decodeURIComponent);
   if(base==='personal')targetSegments=rest;
   else {const resolved=await resolveIdPath(base,rest);if(!resolved)return unavailable(404);targetSegments=resolved;}
  } catch { return unavailable(400); }
  const targetName = targetSegments.at(-1);
  if (!targetName || !validName(targetName) || targetSegments.length>64) return unavailable(400);
  const targetParent = resolveFolder(folders,targetSegments.slice(0,-1));
  if (!targetParent) return unavailable(404);

  const moving = targetParent.parent!==sourceParent.parent;
  if (!moving && targetName===leaf) return unavailable(204);
  const updated = await updateGraph(graphRequest('PATCH',moving
    ? { parentReference:{ id:targetParent.parent??'root',driveId:'personal' },...(targetName!==leaf?{name:targetName}:{}) } : { name:targetName }),path);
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
  if (size>5*1024*1024*10000) return unavailable(413);
  if(!request.body)return unavailable(400);
  const large=size>16*1024*1024;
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
    const issued = await issueUpload(localRequest({filename,title:filename,mimeType,sizeBytes:size,visibility:'private',...(large?{durable:true}:{})}));
    if (!issued.ok) return issued;
    const intent = await issued.json() as { uploadId:string; uploadUrl:string; headers:Record<string,string> };
    if(large)await storeDavMultipart(owner,intent.uploadId,filename,mimeType,size,request.body);
    else {
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength !== size) return unavailable(400);
      const uploaded = await fetch(intent.uploadUrl,{method:'PUT',headers:intent.headers,body:bytes,redirect:'error'});
      if (!uploaded.ok) return unavailable(502);
    }
    const completed = await completeUpload(localRequest({uploadId:intent.uploadId}));
    if (!completed.ok) return completed;
    const result = await completed.json() as { id:string };
    if (parent.parent) {
      const placement = await mutateWorkspace(owner,{action:'move',keys:['upload:'+result.id],folderId:parent.parent});
      if (!placement.results?.[0]?.ok) {
        return Response.json({error:'File uploaded to My Files, but its destination folder became unavailable.'},{status:409,headers});
      }
    }
    return new Response(null,{status:201,headers:{...headers,'Oc-Fileid':result.id,Location:parent.item.href+'f_'+result.id}});
  } catch(error) {
    return unavailable(error instanceof UploadLengthError?400:503);
  }
}

const trashHref='/dav/spaces/trash-bin/personal/';
export async function trash(request:NextRequest,segments:string[]){
 const student=await getStudentContext();if(student.mode!=='ready'||!student.userId)return unavailable(401);
 const owner=student.userId;
 if(request.method==='POST'&&request.headers.get('x-ca-files-dav-write')==='MOVE'){
  if(!isFilesSameOrigin(request))return unavailable(403);
  const match=segments.length===1?/^[df]_([A-Za-z0-9_-]{1,128})$/.exec(segments[0]):null;
  if(!match)return unavailable(404);
  const url=new URL(request.url);let target:URL;
  try{target=new URL(request.headers.get('destination')??'',url);}catch{return unavailable(400);}
  if(target.origin!==url.origin||!target.pathname.startsWith('/api/my-files-2/dav/spaces/personal/')||target.search||target.hash)return unavailable(403);
  return createGraph(request,{params:Promise.resolve({segments:['drives','personal','items',match[1],'restore']})});
 }
 if(request.method!=='GET'||request.headers.get('x-ca-files-propfind')!=='1'||segments.length)return unavailable(405);
 const depth=request.headers.get('depth')??'0';if(depth!=='0'&&depth!=='1')return unavailable(403);
 try{
  const items:Item[]=[{id:'trash',name:'Trash',href:trashHref,folder:true}];let cursor:string|undefined;
  if(depth==='1')do{
   const page=await listWorkspace(owner,student.subjectIds,{collection:'my',view:'trash',uploadsOnly:true,filesOnly:true,limit:96,sort:'name',direction:'asc',cursor});
   const originalPath=(id?:string|null)=>{const parts:string[]=[];const seen=new Set<string>();while(id){if(seen.has(id))return '/';seen.add(id);const f=page.folders.find(f=>f.id===id);if(!f)return '/';parts.unshift('d_'+f.id);id=f.parent_id;}return '/'+parts.join('/');};
   if(!cursor)for(const f of page.trashFolders??[]){if(f.trashed_at)items.push({id:f.id,href:trashHref+'d_'+f.id,name:f.name,folder:true,trashedAt:f.trashed_at,originalPath:originalPath(f.parent_id)});}
   for(const f of page.files)if(f.canManage&&f.key.startsWith('upload:')&&f.trashedAt)items.push({id:f.id,href:trashHref+'f_'+f.id,name:displayFileName(f.name,f.extension),folder:false,size:f.size??undefined,trashedAt:f.trashedAt,originalPath:originalPath(f.folderId)});
   cursor=page.nextCursor??undefined;if(items.length>5000)return unavailable(507);
  }while(cursor);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">${items.map(item=>properties(item,owner)).join('')}</d:multistatus>`,{status:207,headers:{...headers,'Content-Type':'application/xml; charset=utf-8'}});
 }catch{return unavailable(503);}
}

export async function versions(request:NextRequest,id:string,tail:string[]){
 const student=await getStudentContext();if(student.mode!=='ready'||!student.userId)return unavailable(401);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(id)||tail.length>1)return unavailable(404);
 try{
  const {versions:history}=await fileActivity(student.userId,'upload:'+id);
  if(tail.length===1){
   const version=history.find(v=>v.id===tail[0]);if(!version)return unavailable(404);
   if(request.method==='POST'&&request.headers.get('x-ca-files-dav-write')==='COPY'){
    if(!isFilesSameOrigin(request))return unavailable(403);
    const destination=new URL(request.headers.get('destination')??'',request.url);
    if(destination.origin!==new URL(request.url).origin||destination.search||destination.hash)return unavailable(403);
    // The version belongs to one immutable resource identity, never copy into another file.
    const targetPrefix='/api/my-files-2/dav/files/spaces/';
    const alternate='/api/my-files-2/dav/spaces/';
    const prefix=destination.pathname.startsWith(targetPrefix)?targetPrefix:alternate;
    if(!destination.pathname.startsWith(prefix))return unavailable(403);
    const [base,...rest]=destination.pathname.slice(prefix.length).split('/').filter(Boolean).map(decodeURIComponent);
    const target=base==='personal'?rest:await resolveIdPath(base,rest);
    const source=await resolveIdPath(id,[]);
    if(!target||!source)return unavailable(404);
    const canonical=target.join('/')===source.join('/');
    // The native version restore may name the original file within its parent.
    const named=target.length===source.length&&target.slice(0,-1).join('/')===source.slice(0,-1).join('/');
    if(!canonical&&!named)return unavailable(409);
    if(!canonical){
      const row=await getHotD1Database().prepare('SELECT title,extension FROM uploaded_resources WHERE id=?1 AND owner_user_id=?2').bind(id,student.userId).first<{title:string;extension:string}>();
      if(!row||displayFileName(row.title,row.extension)!==target.at(-1))return unavailable(409);
    }
    return createGraph(request,{params:Promise.resolve({segments:['drives','personal','items',id,'versions',tail[0],'restoreVersion']})});
   }
   return unavailable(405);
  }
  if(request.method!=='GET'||request.headers.get('x-ca-files-propfind')!=='1')return unavailable(405);
  const href='/dav/meta/'+id+'/v/';
  const items:Item[]=[{href,id,name:'Versions',folder:true},...history.map(v=>({href:href+encodeURIComponent(String(v.id)),id:String(v.id),name:String(v.id),folder:false,size:Number(v.size_bytes),modified:String(v.created_at)}))];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><d:multistatus xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns">${items.map(item=>properties(item,student.userId!)).join('')}</d:multistatus>`,{status:207,headers:{...headers,'Content-Type':'application/xml; charset=utf-8'}});
 }catch{return unavailable(404);}
}

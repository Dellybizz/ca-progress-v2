import { isFilesSameOrigin } from '@/lib/resources/my-files-2-oidc';
import { optionalUser } from '@/lib/auth/server';
import type { NextRequest } from 'next/server';
import { GET as getResourceAccess } from '@/app/api/v1/resources/[id]/access/route';
import { getHotD1Database } from '@/lib/data/d1/runtime';
import { getStudentContext } from '@/lib/academic/student-context';
import { fileActivity } from '@/lib/resources/lifecycle';
import { MIME_BY_EXTENSION } from '@/lib/resources/validation';
import { listWorkspace, mutateWorkspace, type WorkspaceFolder } from '@/lib/resources/workspace';


const driveId = 'personal';
const rootId = 'root';
const readAction='libre.graph/driveItem/content/read';
const allowedActions=(folder:boolean,privateFile=true)=>[readAction,'libre.graph/driveItem/standard/delete',...(folder||privateFile?['libre.graph/driveItem/path/update']:[]),...(folder?['libre.graph/driveItem/children/create']:[])];
function folderPath(folders:WorkspaceFolder[],id?:string|null){
 const parts:string[]=[];const seen=new Set<string>();while(id){if(seen.has(id))return null;seen.add(id);const f=folders.find(v=>v.id===id);if(!f)return null;parts.unshift('d_'+f.id);id=f.parent_id;}return '/'+parts.join('/');
}
function displayFileName(name:string,extension?:string){
 const ext=extension?.toLowerCase();
 return ext&&/^[a-z0-9]+$/.test(ext)&&!name.toLowerCase().endsWith('.'+ext)?name+'.'+ext:name;
}

function fileItem(entry:Awaited<ReturnType<typeof listWorkspace>>['files'][number],folders:WorkspaceFolder[]){
 return {id:entry.id,name:displayFileName(entry.name,entry.extension),size:entry.size??undefined,lastModifiedDateTime:entry.modified,
 eTag:entry.workspaceRevision===undefined?undefined:`"${entry.workspaceRevision}"`,
 parentReference:{driveId,id:entry.folderId??rootId,path:folderPath(folders,entry.folderId)??'/'},
 file:{mimeType:MIME_BY_EXTENSION[entry.extension?.toLowerCase()]?.[0]??'application/octet-stream'},
 '@libre.graph.permissions.actions.allowedValues':allowedActions(false,entry.visibility==='private'),
 ...(entry.processingState==='ready'&&(entry.kind==='image'||entry.thumbnailAvailable)?{thumbnails:[{id:'0',medium:{url:'/api/resources/'+encodeURIComponent(entry.id)+'/preview'}}]}:{}),
 '@libre.graph.me.following':entry.starred===true};
}
type RouteContext = { params: Promise<{ segments: string[] }> };
const json = (value: unknown, status = 200) => Response.json(value, {
  status,
  headers: { 'Cache-Control': 'private, no-store' }
});

const error = (status: number, code: string, message: string) =>
  json({ error: { code, message } }, status);

function childrenParent(segments: string[]) {
  const path = segments.join('/');
  if (path === 'drives/personal/root/children' || path === 'me/drive/root/children') return rootId;
  if (segments.length === 5 && segments[0] === 'drives' && segments[1] === driveId &&
      segments[2] === 'items' && segments[4] === 'children') return segments[3]==='personal'?rootId:segments[3];
}

function itemId(segments: string[]) {
  if (segments.length === 4 && segments[0] === 'drives' && segments[1] === driveId && segments[2] === 'items') {
    return segments[3] !== rootId && segments[3] !== driveId ? segments[3] : undefined;
  }
}

function validMutationOrigin(request: Request) {
  return isFilesSameOrigin(request);
}

async function jsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) {
    return error(401, 'authenticationRequired', 'Sign in to CA Progress to open your files.');
  }

  const { segments } = await params;
  const path = segments.join('/');
  const drive = { id: driveId, name: 'Personal', driveType: 'personal', driveAlias: 'personal/home', owner: { user: { id: student.userId } }, webUrl: new URL('/my-files-2/app/', request.url).href, root: { id: driveId, name: 'Personal', folder: {}, '@libre.graph.permissions.actions.allowedValues': allowedActions(true) } };
  if (path === 'me') {
    const user = await optionalUser();
    if (!user || user.id !== student.userId) return error(401,'authenticationRequired','Sign in to CA Progress.');
    return json({ id: user.id, displayName: user.displayName || 'CA Progress student',onPremisesSamAccountName:user.id });
  }
  if (path === 'me/drives' || path === 'drives') {
    const filter = new URL(request.url).searchParams.get('$filter');
    const type = /driveType eq '?([A-Za-z]+)'?/.exec(filter ?? '')?.[1];
    return json({ value:!type || type === 'personal' ? [drive] : [] });
  }
  if (path === 'me/drive' || path === 'drives/personal') return json(drive);

  if (segments.length === 5 && segments[0] === 'drives' && segments[1] === driveId &&
      segments[2] === 'items' && segments[4] === 'content') {
    const id = segments[3];
    const owned = await getHotD1Database().prepare(
      'SELECT id FROM uploaded_resources WHERE id=?1 AND owner_user_id=?2'
    ).bind(id, student.userId).first();
    if (!owned) return error(404, 'itemNotFound', 'File not found.');
    const access = await getResourceAccess(request, { params: Promise.resolve({ id }) });
    if (!access.ok) {
      return error(access.status, 'contentUnavailable', 'This file is unavailable for download.');
    }
    const result = await access.json() as { url?: string };
    if (!result.url) return error(503, 'serviceUnavailable', 'Download access is temporarily unavailable.');
    return new Response(null, {
      status: 302,
      headers: { Location: result.url, 'Cache-Control': 'private, no-store' }
    });
  }

  if (segments.length === 5 && segments[4] === 'versions') {
    const id = itemId(segments.slice(0,4));
    if (!id) return error(404, 'itemNotFound', 'File not found.');
    try {
      const { versions } = await fileActivity(student.userId, `upload:${id}`);
      return json({ value: versions.map(version => ({
        id: version.id,
        lastModifiedDateTime: version.created_at,
        size: version.size_bytes
      })) });
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'File not found or not owned by you.') {
        return error(404, 'itemNotFound', 'File not found.');
      }
      return error(503, 'serviceUnavailable', 'File versions could not be loaded.');
    }
  }

  const single=itemId(segments);
  if(single){
   const db=getHotD1Database();
   const file=await db.prepare("SELECT u.id,w.folder_id FROM uploaded_resources u LEFT JOIN resource_workspace_entries w ON w.entity_kind='upload' AND w.entity_id=u.id WHERE u.id=?1 AND u.owner_user_id=?2 AND w.trashed_at IS NULL").bind(single,student.userId).first<{id:string;folder_id:string|null}>();
   try{
    if(file){
     let cursor:string|undefined;
     do{
      const page=await listWorkspace(student.userId,student.subjectIds,{collection:'my',view:'folder',uploadsOnly:true,folder:file.folder_id??undefined,limit:96,sort:'name',direction:'asc',cursor});
      const found=page.files.find(entry=>entry.id===single&&entry.canManage);
      if(found)return json(fileItem(found,page.folders));
      cursor=page.nextCursor??undefined;
     }while(cursor);
    }else{
     const page=await listWorkspace(student.userId,student.subjectIds,{collection:'my',view:'folder',uploadsOnly:true,limit:1});
     const folder=page.folders.find(entry=>entry.id===single);
     if(folder&&folderPath(page.folders,folder.parent_id)!==null)return json({id:single,name:folder.name,folder:{},parentReference:{driveId,id:folder.parent_id??rootId,path:folderPath(page.folders,folder.parent_id)},'@libre.graph.permissions.actions.allowedValues':allowedActions(true)});
    }
   }catch{return error(503,'serviceUnavailable','Item could not be loaded.');}
   return error(404,'itemNotFound','Item not found.');
  }
  const parent = childrenParent(segments);
  if (!parent) return error(404, 'itemNotFound', 'This resource is unavailable.');

  const query = new URL(request.url).searchParams;
  const cursor = query.get('$skiptoken') || undefined;
  try {
    const folder = parent === rootId ? undefined : parent;
    const page = await listWorkspace(student.userId, student.subjectIds, {
      collection: 'my',
      view: 'folder',
      folder,
      filesOnly: true,
      sort: 'name',
      direction: 'asc',
      limit: 96,
      cursor
    });

    const parentReference = { driveId, id: parent, path:folderPath(page.folders,folder)??'/' };
    const folders = cursor ? [] : page.folders.filter(entry => entry.parent_id === (folder ?? null)).map(entry => ({
      id: entry.id,
      name: entry.name,
      parentReference,
      folder: {}, '@libre.graph.permissions.actions.allowedValues': allowedActions(true)
    }));
    const files = page.files.filter(entry => entry.canManage && entry.key.startsWith('upload:')).map(entry => fileItem(entry,page.folders));

    const next = new URL(request.url);
    if (page.nextCursor) next.searchParams.set('$skiptoken', page.nextCursor);
    return json({
      value: [...folders, ...files],
      ...(page.nextCursor ? { '@odata.nextLink': next.pathname + next.search } : {})
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (message.includes('page expired')) {
      return error(409, 'listingChanged', 'Files changed. Reload this folder from the beginning.');
    }
    if (message === 'Folder not found.') return error(404, 'itemNotFound', 'Folder not found.');
    return error(503, 'serviceUnavailable', 'Files could not be loaded.');
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  if (!validMutationOrigin(request)) return error(403, 'accessDenied', 'Invalid request origin.');
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) {
    return error(401, 'authenticationRequired', 'Sign in to CA Progress to open your files.');
  }
  const segments = (await params).segments;
  if(segments.join('/')==='search/query'){
    const input=await jsonObject(request);const requests=input?.requests;
    if(!Array.isArray(requests)||requests.length!==1)return error(400,'invalidRequest','Provide one search request.');
    const search=requests[0];const raw=search?.query?.queryString;const from=search?.from??0;const size=search?.size??96;
    // OpenCloud's default UI emits a quoted KQL name expression, not raw text.
    const native=typeof raw==='string'?/^name:"\*((?:[^"]|"")*)\*"(?: AND scope:personal)?$/.exec(raw):null;
    const needle=native?native[1].replaceAll('""','"'):raw;
    if(typeof needle!=='string'||needle.length>160||!Number.isInteger(from)||from<0||from>5000||!Number.isInteger(size)||size<1||size>500)return error(400,'invalidRequest','Invalid search request.');
    const hits:unknown[]=[];let cursor:string|undefined;let scanned=0;let total=0;
    try{
      do{
        const page=await listWorkspace(student.userId,student.subjectIds,{collection:'my',view:'all',uploadsOnly:true,filesOnly:true,query:needle,...(native?{nameOnly:true}:{}),sort:'name',direction:'asc',limit:96,cursor});
        total=page.total;
        for(const entry of page.files){if(!entry.canManage||!entry.key.startsWith('upload:')||folderPath(page.folders,entry.folderId)===null)continue;if(scanned++>=from&&hits.length<size)hits.push({hitId:entry.id,resource:fileItem(entry,page.folders)});}
        cursor=page.nextCursor??undefined;
      }while(cursor&&hits.length<size);
      return json({value:[{hitsContainers:[{hits,total,moreResultsAvailable:from+hits.length<total&&hits.length>0}]}]});
    }catch{return error(503,'serviceUnavailable','Search could not be loaded.');}
  }
  const target = itemId(segments.slice(0,4));
  const restoreVersion = segments.length === 7 && segments[4] === 'versions' && segments[6] === 'restoreVersion';
  const restoreItem = segments.length === 5 && segments[4] === 'restore';
  if (target && (restoreVersion || restoreItem)) {
    const owner = student.userId;
    const db = getHotD1Database();
    try {
      const upload = await db.prepare('SELECT id FROM uploaded_resources WHERE id=?1 AND owner_user_id=?2')
        .bind(target,owner).first();
      if (upload) {
        const result = await mutateWorkspace(owner, {
          action: restoreVersion ? 'restore-version' : 'restore',
          keys: [`upload:${target}`],
          ...(restoreVersion ? { versionId: segments[5] } : {})
        }, db);
        if (!result.results?.[0]?.ok) {
          return error(409, 'restoreUnavailable', 'This file or version could not be restored.');
        }
      } else {
        if (restoreVersion) return error(404, 'itemNotFound', 'File not found.');
        await mutateWorkspace(owner, { action: 'restore-folder', id: target }, db);
      }
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } });
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'Folder not found.') {
        return error(404, 'itemNotFound', 'Item not found.');
      }
      return error(409, 'restoreUnavailable', 'This item could not be restored.');
    }
  }
  const parent = childrenParent(segments);
  if (!parent) return error(404, 'itemNotFound', 'Folder not found.');
  const input = await jsonObject(request);
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 120 || !input?.folder || typeof input.folder !== 'object') {
    return error(400, 'invalidRequest', 'Provide a folder name of 1–120 characters.');
  }
  try {
    const result = await mutateWorkspace(student.userId, {
      action: 'create-folder', name, folderId: parent === rootId ? null : parent
    });
    return json({ id: result.id, name, folder: {}, parentReference: { id: parent, driveId } }, 201);
  } catch (cause) {
    if (cause instanceof Error && cause.message === 'Folder not found.') {
      return error(404, 'itemNotFound', 'Folder not found.');
    }
    return error(409, 'folderConflict', 'The folder could not be created. Reload and try again.');
  }
}

async function changeItem(request: NextRequest, params: RouteContext['params'], remove: boolean) {
  if (!validMutationOrigin(request)) return error(403, 'accessDenied', 'Invalid request origin.');
  const student = await getStudentContext();
  if (student.mode !== 'ready' || !student.userId) {
    return error(401, 'authenticationRequired', 'Sign in to CA Progress to open your files.');
  }
  const id = itemId((await params).segments);
  if (!id) return error(404, 'itemNotFound', 'Item not found.');

  const input = remove ? null : await jsonObject(request);
  const name = typeof input?.name === 'string' ? input.name.trim() : undefined;
  const destination = input?.parentReference as { id?: unknown; driveId?: unknown } | undefined;
  if (!remove && ((!name && !destination) || (name !== undefined && (!name || name.length > 120)) ||
      (destination && (typeof destination.id !== 'string' || !destination.id ||
        (destination.driveId !== undefined && destination.driveId !== driveId))))) {
    return error(400, 'invalidRequest', 'Provide a valid name or a destination in the personal drive.');
  }
  const match = request.headers.get('if-match');
  const version = match && match !== '*' ? /^"(\d+)"$/.exec(match) : null;
  if (match && match !== '*' && (!version || !Number.isSafeInteger(Number(version[1])))) {
    return error(412, 'preconditionFailed', 'Reload the file before applying this change.');
  }

  const db = getHotD1Database();
  const owner = student.userId;
  const [file, folder] = await Promise.all([
    db.prepare('SELECT id,title FROM uploaded_resources WHERE id=?1 AND owner_user_id=?2').bind(id,owner).first<{id:string;title:string}>(),
    db.prepare('SELECT id,name FROM resource_folders WHERE id=?1 AND owner_user_id=?2 AND trashed_at IS NULL').bind(id,owner).first<{id:string;name:string}>()
  ]);
  if (!file && !folder) return error(404, 'itemNotFound', 'Item not found.');
  if (version && (folder || (name && !destination))) {
    return error(412, 'preconditionFailed', 'A conditional change is unavailable for this operation.');
  }

  const folderId = (destination?.id === rootId || destination?.id === driveId) ? null : destination?.id;
  const key = `upload:${id}`;
  try {
    const result = file
      ? await mutateWorkspace(owner, {
          action: remove ? 'trash' : name && destination ? 'move-rename' : name ? 'rename' : 'move',
          keys: [key], name, folderId,
          ...(version ? { expectedWorkspaceRevisions: { [key]: Number(version[1]) } } : {})
        }, db)
      : await mutateWorkspace(owner, {
          action: remove ? 'delete-folder' : name && destination ? 'move-rename-folder' : name ? 'rename-folder' : 'move-folder',
          id, name, folderId
        }, db);
    const failure = result.results?.find(entry => !entry.ok);
    if (failure || (file && !result.results?.length)) {
      return error(version ? 412 : 409, version ? 'preconditionFailed' : 'workspaceConflict',
        'The change could not be saved. Reload and try again.');
    }
    if (remove) return new Response(null, { status: 204, headers: { 'Cache-Control': 'private, no-store' } });
    return json({
      id, name: name ?? file?.title ?? folder?.name,
      ...(file ? { file: {} } : { folder: {} }),
      ...(destination ? { parentReference: { id: destination.id, driveId } } : {})
    });
  } catch (cause) {
    if (cause instanceof Error && cause.message === 'Folder not found.') {
      return error(404, 'itemNotFound', 'Folder not found.');
    }
    return error(409, 'workspaceConflict', 'The change could not be saved. Reload and try again.');
  }
}

export function PATCH(request: NextRequest, { params }: RouteContext) {
  return changeItem(request, params, false);
}

export function DELETE(request: NextRequest, { params }: RouteContext) {
  return changeItem(request, params, true);
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: "export * as graph from './app/api/my-files-2/graph/v1.0/[...segments]/route'; export * as dav from './app/api/my-files-2/dav/spaces/personal/[[...segments]]/route'; export * as session from './app/api/my-files-2/session/route';",
    resolveDir: process.cwd(),
    loader: 'ts'
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  plugins: [{
    name: 'fixture-services',
    setup(build) {
      const fixtures = {
        'server-only': '',
        '@/lib/cloudflare/runtime-env': 'export const getServerRuntimeValue=()=>"";',
        '@/lib/academic/student-context': 'export const getStudentContext = () => globalThis.fixture.student;',
        '@/app/api/resources/upload-url/route': 'export const POST=(request)=>globalThis.fixture.issue(request);',
        '@/app/api/resources/upload-complete/route': 'export const POST=(request)=>globalThis.fixture.complete(request);',
        '@/lib/auth/server': 'export const optionalUser = () => globalThis.fixture.user;',
        '@/lib/resources/lifecycle': 'export const fileActivity = (...args) => globalThis.fixture.activity(...args);',
        '@/lib/data/d1/runtime': 'export const getHotD1Database = () => globalThis.fixture.db;',
        '@/lib/resources/workspace': 'export const workspaceFolders = (...args) => globalThis.fixture.folders(...args); export const listWorkspace = (...args) => globalThis.fixture.list(...args); export const mutateWorkspace = (...args) => globalThis.fixture.mutate(...args);',
        '@/app/api/v1/resources/[id]/access/route': 'export const GET = (...args) => globalThis.fixture.access(...args);'
      };
      build.onResolve({ filter: /^(server-only|@\/)/ }, ({ path }) => path in fixtures ? { path, namespace: 'fixture' } : undefined);
      build.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: fixtures[path] }));
    }
  }]
});
const { graph: route, dav, session } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const origin = 'https://files.test';
const folderPath = 'drives/personal/root/children';

function request(method, path, body, headers = {}) {
  return route[method](new Request(origin + '/api/my-files-2/graph/v1.0/' + path, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }), { params: Promise.resolve({ segments: path.split('?')[0].split('/') }) });
}

test('the adapter requires CA Progress sign-in and rejects cross-origin writes', async () => {
  globalThis.fixture = { student: { mode: 'guest' } };
  assert.equal((await request('GET', 'me')).status, 401);
  assert.equal((await request('POST', folderPath, { name: 'Revision', folder: {} }, { Origin: 'https://foreign.test' })).status, 403);
  assert.equal((await request('POST', folderPath, { name: 'Revision', folder: {} })).status, 401);
});

test('the adapter uses the signed-in owner and existing guarded storage operations', async () => {
  const writes = [];
  globalThis.fixture = {
    student: { mode: 'ready', userId: 'alice', subjectIds: ['accounting'] },
    db: { prepare: (sql) => ({ bind: (id, owner) => ({ first: async () => {
      assert.equal(owner, 'alice');
      return sql.includes('uploaded_resources') && id === 'mine' ? { id, title: 'Original' } : null;
    } }) }) },
    mutate: async (owner, body) => {
      assert.equal(owner, 'alice');
      writes.push(body);
      return body.action === 'create-folder' ? { id: 'new-folder' } : { results: [{ ok: true }] };
    },
    access: async () => Response.json({ url: 'https://storage.test/signed' })
  };

  assert.equal((await request('POST', folderPath, { name: 'Revision', folder: {} })).status, 201);
  assert.equal((await request('PATCH', 'drives/personal/items/foreign', { name: 'Renamed' })).status, 404);
  assert.equal((await request('PATCH', 'drives/personal/items/mine', { name: 'Renamed', parentReference: { id: 'other-folder' } })).status, 400);
  assert.equal((await request('PATCH', 'drives/personal/items/mine', { parentReference: { id: 'root' } }, { 'If-Match': '"17"' })).status, 200);
  assert.equal(writes[1].action, 'move');
  assert.equal(writes[1].folderId, null);
  assert.deepEqual(writes[1].expectedWorkspaceRevisions, { 'upload:mine': 17 });
  assert.equal((await request('DELETE', 'drives/personal/items/mine')).status, 204);
  assert.equal(writes[2].action, 'trash');
  assert.equal((await request('GET', 'drives/personal/items/foreign/content')).status, 404);
  const download = await request('GET', 'drives/personal/items/mine/content');
  assert.equal(download.headers.get('location'), 'https://storage.test/signed');
  assert.equal(download.headers.get('cache-control'), 'private, no-store');
});

test('WebDAV lists escaped metadata, limits depth and resolves only children of the signed-in folder', async () => {
  const folders = [{ id: 'school', parent_id: null, name: 'Law & audit' }, { id: 'sub', parent_id: 'school', name: 'Tax' }];
  globalThis.fixture = {
    student: { mode: 'ready', userId: 'alice', subjectIds: [] },
    folders: async owner => { assert.equal(owner, 'alice'); return folders; },
    list: async (owner, subjects, query) => {
      assert.equal(owner, 'alice');
      assert.equal(query.folder, 'school');
      return { files: [{ key: 'upload:u1', id: 'u1', canManage: true, name: '<notes>.pdf', size: 123 }], nextCursor: null };
    }
  };
  const invoke = (segments, depth) => dav.GET(new Request(origin + '/api/my-files-2/dav/spaces/personal/', {
    headers: { 'x-ca-files-propfind': '1', depth }
  }), { params: Promise.resolve({ segments }) });
  const response = await invoke(['d_school'], '1');
  assert.equal(response.status, 207);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const listing = await response.text();
  assert.match(listing, /Law &amp; audit/);
  assert.match(listing, /&lt;notes&gt;\.pdf/);
  assert.match(listing, /d_school\/d_sub\//);
  assert.match(listing, /d_school\/f_u1/);
  assert.equal((await invoke(['d_sub'], '0')).status, 404);
  assert.equal((await invoke(['f_u1','d_school'], '0')).status, 404);
  assert.equal((await invoke([], 'infinity')).status, 403);
});

test('the CA Progress session endpoint returns only the validated identity and a fixed login destination', async () => {
  const url = origin + '/api/my-files-2/session?next=https://foreign.test/';
  globalThis.fixture = { student: { mode: 'guest' } };
  const guest = await session.GET(new Request(url));
  assert.equal(guest.status, 401);
  assert.equal((await guest.json()).loginUrl, '/login?next=%2Fmy-study-files');
  assert.equal((await session.GET(new Request(url, { headers: { Origin: 'https://foreign.test' } }))).status, 403);
  globalThis.fixture = {
    student: { mode: 'ready', userId: 'alice' },
    user: { id: 'alice', displayName: 'Alice', email: 'private@example.test' }
  };
  const signedIn = await session.GET(new Request(url));
  assert.equal(signedIn.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await signedIn.json(), { authenticated: true, user: { id: 'alice', displayName: 'Alice' } });
});

test('version listing and version restoration use the requested owner and resource', async () => {
  globalThis.fixture = {
    student: { mode: 'ready', userId: 'alice' },
    db: { prepare: () => ({ bind: (id, owner) => ({ first: async () => owner === 'alice' && id === 'mine' ? { id } : null }) }) },
    activity: async (owner, key) => {
      assert.equal(owner, 'alice');
      if (key !== 'upload:mine') throw Error('File not found or not owned by you.');
      return { versions: [{ id: 'revision', created_at: '2026-12-17T00:00:00Z', size_bytes: 50, version_resource_id: 'retained' }] };
    },
    mutate: async (owner, body) => {
      assert.equal(owner, 'alice');
      assert.deepEqual(body, { action: 'restore-version', keys: ['upload:mine'], versionId: 'revision' });
      return { results: [{ ok: true }] };
    }
  };
  const versions = await request('GET','drives/personal/items/mine/versions');
  assert.deepEqual(await versions.json(), { value: [{ id: 'revision', lastModifiedDateTime: '2026-12-17T00:00:00Z', size: 50 }] });
  assert.equal((await request('GET','drives/personal/items/foreign/versions')).status,404);
  assert.equal((await request('POST','drives/personal/items/mine/versions/revision/restoreVersion')).status,204);
  assert.equal((await request('POST','drives/personal/items/foreign/versions/revision/restoreVersion')).status,404);
});

test('WebDAV PUT delegates quota and completion and rejects disallowed content before reserving storage', async () => {
  globalThis.fixture = {
    student: { mode:'ready',userId:'alice',subjectIds:[] },
    folders: async()=>[],
    issue: async request=>{
      const body=await request.json();
      assert.deepEqual(body,{filename:'paper.pdf',title:'paper.pdf',mimeType:'application/pdf',sizeBytes:4,visibility:'private'});
      return Response.json({error:'Quota reached'},{status:403});
    }
  };
  const upload=(filename,type)=>dav.PUT(new Request(origin+'/api/my-files-2/dav/spaces/personal/'+filename,{
    method:'PUT',headers:{Origin:origin,'Content-Type':type,'Content-Length':'4'},body:'test'
  }),{params:Promise.resolve({segments:[filename]})});
  assert.equal((await upload('program.exe','application/octet-stream')).status,415);
  assert.equal((await upload('paper.pdf','application/pdf')).status,403);
});

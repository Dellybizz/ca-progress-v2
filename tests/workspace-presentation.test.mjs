import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {safeViewerOrigin,resourceReturn,viewerHref,isViewerRoute,rememberViewerOrigin,trackedViewerOrigin} from '../lib/resources/preview-navigation.ts';
import {isFullSizeWorkspace} from '../lib/shell/workspace-presentation.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('viewer returns to exact original page and query, not always Resources',()=>{
 for(const origin of ['/my-study-files?fmFolder=abc&fmView=folder','/resources?subject=Law&page=2','/practice/session/abc?question=2','/chapters/abc#resources','/community/general','/admin/resources/library']){
  const href=viewerHref('/resources/xyz/view?revision=123',origin);
  const query=new URL(href,'https://example.test').searchParams;
  assert.equal(query.get('from'),origin);assert.equal(query.get('revision'),'123');
  assert.equal(resourceReturn(query.get('from')),origin);
 }
 for(const unsafe of ['//evil.example','https://evil.example','/\\evil.example','/%2f/evil.example','/api/resources/id/access','/resources/abc/view','/resources/library/abc','/login?next=/resources'])assert.equal(safeViewerOrigin(unsafe),null,unsafe);
 assert.equal(resourceReturn(null,'/my-study-files'),'/my-study-files');
 assert.equal(isViewerRoute('/resources/library/abc'),true);
 const saved=new Map();globalThis.sessionStorage={setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)};
 rememberViewerOrigin('/my-study-files?fmFolder=abc','/resources/xyz/view');
 assert.equal(trackedViewerOrigin('/resources/xyz/view'),'/my-study-files?fmFolder=abc');
 assert.equal(trackedViewerOrigin('/resources/other/view'),null);
 delete globalThis.sessionStorage;
});
test('registered workspace routes share persistent header and explicit expansion',()=>{
 for(const path of ['/notes','/notes/new','/notes/id','/resources/xyz/view','/resources/library/xyz','/practice/session/abc'])assert.equal(isFullSizeWorkspace(path),true,path);
 assert.equal(isFullSizeWorkspace('/tests/centre','id'),true);
 for(const path of ['/resources','/dashboard','/my-study-files','/tests/centre'])assert.equal(isFullSizeWorkspace(path),false,path);
 assert.match(read('components/shell/app-shell.tsx'),/<WorkspacePresentation>\{children\}<\/WorkspacePresentation>/);
 const css=read('app/styles/workspace-presentation.css');
 assert.match(css,/\.mobile-resource-viewer--fullscreen\s*\{[^}]*position:relative!important/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(read('components/notes/notes-v2-workspace.tsx'),/<iframe[^>]*src=\{source\}/);
 for(const path of ['app/(student)/resources/library/[id]/page.tsx','components/resources/resource-preview.tsx'])assert.match(read(path),/<ViewerCloseLink/);
});

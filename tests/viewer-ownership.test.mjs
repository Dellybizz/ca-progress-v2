import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {viewerPermissions,isFileOwner,pdfViewerRestrictions} from '../lib/resources/viewer-permissions.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('owner capabilities are strictly granted and unknown is view only',()=>{
 assert.equal(isFileOwner('owner','owner'),true);
 for(const [owner,viewer] of [['owner','other'],['',''],[undefined,undefined],[null,null]])assert.equal(isFileOwner(owner,viewer),false);
 for(const input of [undefined,null,false,'true',1]){
  assert.ok(Object.values(viewerPermissions(input)).every(value=>!value));
  const r=pdfViewerRestrictions(input);assert.equal(r.readOnly,true);assert.equal(r.features['documents.download'],false);assert.equal(r.features['documents.print'],false);assert.equal(r.features['text.copy'],false);
 }
 assert.ok(Object.values(viewerPermissions(true)).every(Boolean));
 assert.deepEqual(pdfViewerRestrictions(true),{readOnly:false,features:{}});
});
test('shared viewer permissions come from authenticated preview metadata and both download routes check ownership',()=>{
 assert.match(read('app/api/resources/[id]/preview/route.ts'),/canManage:isFileOwner\(allowed.row.owner_user_id,user.id\)/);
 const access=read('app/api/resources/[id]/access/route.ts');
 assert.ok(access.indexOf('!isFileOwner(row.owner_user_id,identity.id)')<access.indexOf('const signed = await'));
 assert.match(access,/query.get\('preview'\)!=='1'/);
 assert.match(read('app/api/v1/resources/[id]/access/route.ts'),/!isFileOwner\(row.owner_user_id,user.id\)/);
 assert.match(read('components/viewers/universal-pdf-viewer.tsx'),/pdfViewerRestrictions\(canManage\)/);
 assert.match(read('components/resources/resource-preview.tsx'),/canManage=\{state.canManage===true\}/);
 assert.match(read('app/api/curated-resources/[id]/[kind]/route.ts'),/query.has\('download'\)&&!preview/);
});

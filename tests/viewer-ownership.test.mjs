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
 const owner=pdfViewerRestrictions(true);assert.equal(owner.readOnly,false);assert.equal(owner.scope,undefined);assert.equal(owner.notAllowed,'hide');
 assert.equal(owner.features['documents.open'],false);assert.equal(owner.features['documents.tabs'],false);
 assert.notEqual(owner.features['documents.download'],false);assert.notEqual(owner.features.annotations,false);
 const reader=pdfViewerRestrictions(false);
 for(const key of ['annotations','shapes','stamps','comments','forms','signatures','pages','attachments','outline.editing','documents.download','documents.print','text.copy','snapshots'])assert.equal(reader.features[key],false,key);
 assert.equal(reader.notAllowed,'hide');assert.deepEqual(reader.scope,['doc.open','doc.render','doc.text.select','doc.text.search','doc.annotate.read','doc.forms.read']);
 for(const key of ['doc.download','doc.print','doc.text.copy','doc.annotate.modify','doc.pages.modify'])assert.ok(!reader.scope.includes(key));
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

test('PDF toolbars omit media controls while remaining owner actions stay gated',()=>{
 for(const path of ['components/viewers/universal-pdf-viewer.tsx','components/resources/pdf-preview.tsx'])assert.match(read(path),/\{canManage===true&&ownerActions\}/);
 const preview=read('components/resources/resource-preview.tsx');
 assert.doesNotMatch(preview,/<FullscreenPdfPreview[^\n]*ownerActions=/);
 assert.match(preview,/const external=state\.canManage&&state\.source/);
 assert.match(preview,/const download=state\.canManage\?/);
 assert.doesNotMatch(read('components/resources/curated-library.tsx'),/<a href=\{source\}>Open original PDF<\/a>/);
});

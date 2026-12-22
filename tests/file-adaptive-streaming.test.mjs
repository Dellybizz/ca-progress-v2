import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileHlsPlayback} from '../lib/resources/file-hls-client.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const id='7988917b-840f-40b1-a9b3-ed54ddc018e8',revision='a'.repeat(64),generation='d5df68be-8bdd-4b45-aa3e-d90b4bdbd5cb';
test('file playback metadata constructs only a same-origin revision-specific stream, not arbitrary links',()=>{
 const info={state:'ready',mimeType:'video/mp4',revision,stream:{generation,heights:[144,180],source:'https://invalid.example/file'}};
 const root='/api/resources/'+id+'/file-hls/'+revision+'/'+generation+'/';
 assert.deepEqual(fileHlsPlayback(id,info),{adaptiveSource:root+'master.m3u8',adaptiveHeights:[144,180],poster:root+'poster.jpg'});
 for(const bad of [{...info,state:'queued'},{...info,mimeType:'application/pdf'},{...info,stream:{generation:'../',heights:[144]}},{...info,stream:{generation,heights:[9999]}},{...info,stream:undefined}])assert.deepEqual(fileHlsPlayback(id,bad),{});
});
test('My Files HLS separately authorizes every request using effective source, inspection and actual current revision',()=>{
 const route=read('app/api/resources/[id]/file-hls/[revision]/[...asset]/route.ts');
 assert.match(route,/await optionalUser\(\)/);assert.match(route,/authorizedPreview\(user.id,id\)/);
 assert.match(route,/allowed.inspection\?\.content_sha256!==revision/);
 assert.match(route,/asset\[0\]!==stream.descriptor.generation/);
 assert.match(route,/hlsPrefix\(stream.sourceId,revision\)/);
 assert.match(route,/touchStorageFile\(db,'resource',id,user.id\)/);
 assert.doesNotMatch(route,/getPublishedVideo/);
 assert.match(route,/private, no-store/);
 const auth=read('lib/resources/preview-access.ts');
 assert.match(auth,/row.owner_user_id!==owner&&!\(row.visibility==='shared'&&row.moderation_status==='approved'\)/u);
});
test('unpublished verified private files can be encoded without altering publication, and quick and full previews share adaptive playback',()=>{
 const cli=read('scripts/resources/publish-video-hls.mjs');
 assert.match(cli,/scope==='--file'/);assert.match(cli,/u.visibility='private'/);
 assert.match(cli,/i.state='ready'/);assert.match(cli,/p.state='published'/);
 assert.match(read('components/resources/resource-preview.tsx'),/fileHlsPlayback\(id,info\)/);
 assert.match(read('components/resources/quick-file-preview.tsx'),/<ResourcePreview .*? compact restoreHref=/);
 assert.match(read('components/resources/resource-preview.tsx'),/if\(video&&compact\)return <UniversalVideoViewer[^\n]*adaptiveSource=\{state.adaptiveSource\}/);
 assert.match(read('components/resources/media-surface.tsx'),/adaptiveSource=\{adaptiveSource\}/);
 assert.match(read('lib/resources/video-quality-control.ts'),/Original quality — additional resolutions have not been encoded/);
});

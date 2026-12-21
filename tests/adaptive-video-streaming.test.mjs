import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {packageVideo,sha256} from '../scripts/resources/package-video-hls.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('HLS remains publication and revision gated with no public caching',()=>{
 const route=read('app/api/resources/[id]/hls/[revision]/[...asset]/route.ts');
 assert.match(route,/await optionalUser\(\)/);
 assert.match(route,/video.source_hash!==revision/);
 assert.match(route,/source.httpEtag!==video.source_etag/);
 assert.match(route,/asset\[0\]!==d.generation/);
 assert.match(route,/allowedHlsAsset\(asset.slice\(1\),d\)/);
 assert.match(route,/private, no-store/);
 const cli=read('scripts/resources/publish-video-hls.mjs');
 assert.ok(cli.indexOf('await Promise.all(paths.slice')<cli.indexOf("await put(prefix+'ready.json'"));
 assert.match(cli,/p.state='published'/);
});
test('published playback has adaptive selection and progressive fallback; file playback is unaffected',()=>{
 const viewer=read('components/viewers/universal-video-viewer.tsx'),adaptive=read('lib/resources/video-adaptive.ts');
 assert.match(viewer,/mode==='published'&&adaptiveSource\?createAdaptivePlayback/);
 assert.match(viewer,/adaptive\?\.dispose\(\)/);
 assert.match(adaptive,/hls.nextLevel=index/);
 assert.match(adaptive,/data.fatal\)fallback/);
 assert.match(adaptive,/video.src=source/);
 const watch=read('components/viewers/published-video-watch.tsx');
 assert.match(watch,/aria-label="Video quality"/);
 assert.match(watch,/track.kind='captions'/);
 assert.match(watch,/<VideoLessonTools lesson=/);
 assert.match(watch,/ca-watch-sequence/);
 assert.match(watch,/ca-watch-coverage/);
 assert.match(read('app/styles/phase7.css'),/\.ca-video-library-grid/);
});
let hasFfmpeg=true;
try{execFileSync('ffmpeg',['-version'],{stdio:'ignore'});execFileSync('ffprobe',['-version'],{stdio:'ignore'});}catch{hasFfmpeg=false;}
test('FFmpeg produces real aligned, independently decodable renditions and refuses a wrong source hash',{skip:!hasFfmpeg},async()=>{
 const temp=await mkdtemp(join(tmpdir(),'cp-hls-test-'));
 try{
  const input=join(temp,'source.mp4');
  execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=30','-t','5','-c:v','libx264','-pix_fmt','yuv420p',input],{stdio:'inherit'});
  const revision=await sha256(input),out=join(temp,'output');
  await assert.rejects(packageVideo(input,'0'.repeat(64),join(temp,'bad')),/revision mismatch/);
  const d=await packageVideo(input,revision,out);
  assert.deepEqual(d.renditions.map(r=>[r.width,r.height,r.segments]),[[256,144,2],[320,180,2]]);
  const master=await readFile(join(out,d.generation,'master.m3u8'),'utf8');
  assert.match(master,/RESOLUTION=256x144/);assert.match(master,/RESOLUTION=320x180/);
  for(const r of d.renditions)execFileSync('ffmpeg',['-nostdin','-v','error','-i',join(out,d.generation,'v'+r.height,'index.m3u8'),'-f','null','-']);
 }finally{await rm(temp,{recursive:true,force:true});}
});

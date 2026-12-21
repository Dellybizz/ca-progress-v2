import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createAdaptivePlayback} from '../lib/resources/video-adaptive.ts';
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
 assert.match(adaptive,/data.fatal&&hls===instance\)recover/);
 assert.match(viewer,/bindPlayerQuality\(skin,adaptive.subscribe\)/);
 assert.match(read('lib/resources/video-quality-control.ts'),/Playback quality/);
 assert.match(read('app/(student)/resources/videos/[id]/view/page.tsx'),/adaptiveHeights=\{hls\?\.renditions\.map/);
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

class TestVideo extends EventTarget {
 _src='';currentTime=0;duration=24;paused=true;ended=false;playbackRate=1;videoHeight=0;native=true;
 canPlayType(){return this.native?'probably':'';}
 set src(value){this._src=value;this.currentTime=0;this.paused=true;}
 get src(){return this._src;}
 play(){this.paused=false;return Promise.resolve();}
 metadata(height){this.videoHeight=height;this.dispatchEvent(new Event('loadedmetadata'));}
}
const master='/api/resources/test/hls/test/master.m3u8',original='/api/resources/test/access';
test('native HLS exposes real manual renditions, returns to Auto and retains playback position and speed',async()=>{
 const video=new TestVideo();let quality;
 const player=createAdaptivePlayback(video,original,master,[180,144],async()=>({default:{isSupported:()=>false}}));
 player.subscribe(q=>{quality=q;});
 await player.start();
 assert.equal(video.src,master);
 assert.deepEqual(quality.levels.map(l=>l.height),[144,180]);
 assert.equal(quality.pending,true);
 video.metadata(144);assert.equal(quality.active,0);assert.equal(quality.selected,-1);
 video.currentTime=11;video.playbackRate=1.5;await video.play();
 quality.choose(1);assert.equal(video.src,master.replace('master.m3u8','v180/index.m3u8'));
 assert.equal(quality.selected,1);assert.equal(quality.pending,true);
 video.metadata(180);
 assert.equal(video.currentTime,11);assert.equal(video.paused,false);assert.equal(video.playbackRate,1.5);assert.equal(quality.active,1);
 quality.choose(-1);assert.equal(video.src,master);video.metadata(144);
 assert.equal(quality.selected,-1);assert.equal(video.currentTime,11);assert.equal(video.paused,false);
 // Actual native adaptive resolution change, not a guessed selected level.
 video.videoHeight=180;video.dispatchEvent(new Event('resize'));assert.equal(quality.active,1);
 player.dispose();
});
test('MSE is preferred over native HLS and selects levels without changing the source',async()=>{
 const instances=[];
 class TestHls{
  static Events={MANIFEST_PARSED:'manifest',LEVEL_SWITCHED:'level',ERROR:'error'};
  static isSupported(){return true;}
  levels=[{height:144},{height:180}];manualLevel=-1;currentLevel=0;callbacks=new Map();
  constructor(){instances.push(this);}
  on(event,callback){this.callbacks.set(event,callback);}
  set nextLevel(index){this.manualLevel=index;if(index>=0)this.currentLevel=index;}
  attachMedia(video){this.video=video;}
  loadSource(source){this.source=source;this.callbacks.get('manifest')();}
  destroy(){this.destroyed=true;}
 }
 const video=new TestVideo();let quality;
 const player=createAdaptivePlayback(video,original,master,[144,180],async()=>({default:TestHls}));
 player.subscribe(q=>{quality=q;});await player.start();
 const instance=instances[0];
 assert.equal(instance.source,master);assert.equal(video.src,'');
 quality.choose(1);assert.equal(instance.manualLevel,1);assert.equal(quality.selected,1);
 quality.choose(-1);assert.equal(instance.manualLevel,-1);
 // Fatal MSE error falls back to native with the same available renditions.
 instance.callbacks.get('error')(null,{fatal:true});
 assert.equal(instance.destroyed,true);assert.equal(video.src,master);assert.deepEqual(quality.levels.map(l=>l.height),[144,180]);
 player.dispose();
});
test('native manual rendition failure restores Auto then falls back to the original only if necessary',async()=>{
 const video=new TestVideo();let quality;
 const player=createAdaptivePlayback(video,original,master,[144,180],async()=>{throw Error('MSE failed to load');});
 player.subscribe(q=>{quality=q;});await player.start();video.metadata(144);
 video.currentTime=6;await video.play();quality.choose(1);
 video.dispatchEvent(new Event('error'));assert.equal(video.src,master);assert.equal(quality.selected,-1);
 video.dispatchEvent(new Event('error'));assert.equal(video.src,original);assert.equal(quality,null);
 video.metadata(180);assert.equal(video.currentTime,6);assert.equal(video.paused,false);
 player.dispose();
});

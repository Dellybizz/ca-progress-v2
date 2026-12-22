import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {configureVideoSkin} from '../scripts/resources/prepare-videojs-assets.mjs';
import {applyCompactVideoLayout} from '../scripts/resources/videojs-layout.mjs';
import {isVideoInPictureInPicture} from '../lib/resources/video-presentation.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('full and quick video preview use one player without native fallback',()=>{
 const media=read('components/resources/media-surface.tsx'),route=read('components/resources/resource-preview.tsx'),quick=read('components/resources/quick-file-preview.tsx');
 assert.match(media,/kind==='video'\)return <UniversalVideoViewer mode="file"/);
 assert.doesNotMatch(media,/<video\b/);
 assert.match(route,/if\(video\)return <FullscreenVideoPreview/);
 assert.match(route,/sourceError=\{state.error\}/);
 assert.match(quick,/<ResourcePreview .*? compact restoreHref=/);
 assert.match(route,/if\(video&&compact\)return <UniversalVideoViewer mode="file"/);
 assert.match(read('app/styles/workspace-presentation.css'),/\.ca-pdf-fullscreen,\.ca-video-fullscreen/);
});
test('video playback is lazy, permission-aware and releases resources on removal',()=>{
 const player=read('components/viewers/universal-video-viewer.tsx');
 assert.match(player,/if\(!container\|\|!source\|\|sourceError\|\|minimized\)return/);
 assert.match(player,/createElement\('video-player'\)/);
 assert.match(player,/createElement\('video-skin'\)/);
 assert.match(player,/canManage===true&&ownerActions/);
 assert.match(player,/video.disableRemotePlayback=true/);
 assert.match(player,/controlslist','nodownload noremoteplayback'/);
 assert.match(player,/video.pause\(\);video.removeAttribute\('src'\);video.load\(\)/);
 assert.match(player,/ca-tab-visible/);
 assert.match(player,/document.visibilityState/);
 assert.match(player,/video.src=source/);
 assert.doesNotMatch(player,/https:\/\//);
});
test('brand-only skin changes are deterministic and fail closed',()=>{
 const fixture='<a href="https://videojs.org/?x=1" class="media-menu-item media-context-menu-item media-context-menu-about">Video.js</a><media-cast-button id="cast">cast</media-cast-button><media-tooltip trigger="cast">cast</media-tooltip><media-airplay-button id="air">cast</media-airplay-button><media-tooltip trigger="air">air</media-tooltip><media-play-button>Play</media-play-button>';
 assert.equal(configureVideoSkin(fixture),'<media-play-button>Play</media-play-button>');
 assert.throws(()=>configureVideoSkin('unexpected'),/Unexpected/);
});
test('pinned published player uses only public hashed assets, not media content',()=>{
 const prep=read('scripts/resources/prepare-videojs-assets.mjs');
 assert.match(prep,/10\.10\.0/);
 assert.match(prep,/actual!==integrity/);
 assert.match(prep,/copyFile\(join\(pkg,'LICENSE'\)/);
 assert.match(read('scripts/resources/prepare-preview-assets.mjs'),/prepareVideoAssets/);
 assert.match(read('public/sw.js'),/url.pathname === "\/viewers\/video\/10\.10\.0-cp5\/player\.js"/);
 assert.match(read('app/api/resources/[id]/access/route.ts'),/Cache-Control':'private, no-store'/);
});

test('compact skin uses the original seek and settings components in two distinct rows',()=>{
 const primary='<media-controls-group class="video-controls-primary video-controls-compact-primary">';
 const secondary='<media-controls-group class="video-controls-secondary video-controls-top-controls">';
 const slider='<media-time-slider class="media-slider media-time-slider video-controls-time-slider">seek</media-time-slider>';
 const time='<media-controls-group class="video-time-slider-group"><media-time type="current"></media-time>'+slider+'<media-time type="remaining" toggle></media-time></media-controls-group>';
 const captions='<media-captions-button class="media-button media-captions-button video-controls-captions-button"></media-captions-button><media-menu>Settings</media-menu>';
 const input=primary+time+captions+'</media-controls-group>\n'+secondary+'<media-pip-button class="media-button media-pip-button" id="pip"></media-pip-button></media-controls-group>`,N=class extends e';
 const result=applyCompactVideoLayout(input);
 assert.ok(result.indexOf('class="ca-video-timeline"')<result.indexOf(primary));
 assert.equal(result.split(slider).length,2);
 assert.ok(result.indexOf(secondary)<result.indexOf(captions));
 assert.match(result,/type="duration"/);
 assert.match(result,/grid-column:1\/-1;grid-row:1/);
 assert.throws(()=>applyCompactVideoLayout('unexpected'),/Unexpected/);
});
test('a native PiP video is never paused solely because its source tab is hidden',()=>{
 const video={},other={};
 assert.equal(isVideoInPictureInPicture(video,{pictureInPictureElement:video}),true);
 assert.equal(isVideoInPictureInPicture(video,{pictureInPictureElement:other}),false);
 assert.equal(isVideoInPictureInPicture(video,{pictureInPictureElement:null}),false);
 assert.equal(isVideoInPictureInPicture({webkitPresentationMode:'picture-in-picture'},{pictureInPictureElement:null}),true);
 const player=read('components/viewers/universal-video-viewer.tsx');
 assert.ok(player.indexOf('if(isVideoInPictureInPicture(video,document))return;')<player.indexOf("document.visibilityState!=='visible'"));
 for(const event of ['enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged']){
  assert.ok(player.includes("'"+event+"'"));
 }
 assert.match(player,/video.addEventListener\(event,syncPictureInPicture\)/);
 assert.match(player,/video.removeEventListener\(event,syncPictureInPicture\)/);
 assert.match(player,/document.exitPictureInPicture\(\)/);
});

test('toolbar mini-player moves the same authorized video across student routes',()=>{
 const provider=read('components/viewers/video-mini-player.tsx'),viewer=read('components/viewers/universal-video-viewer.tsx'),layout=read('app/(student)/layout.tsx');
 assert.match(layout,/<VideoMiniPlayerProvider key=\{context.userId/);
 assert.match(provider,/session.moveTo\(slot.current\);setMini\(session\)/);
 assert.match(provider,/router.replace\(resourceReturn/);
 assert.match(provider,/session.moveTo\(host\);setMini\(null\)/);
 assert.match(provider,/session.attachment=null/);
 assert.match(viewer,/session.attachment===attachment&&!session.minimized/);
 assert.match(viewer,/destination.moveBefore\(player,null\)/);
 assert.match(viewer,/mini\?\.claim\(key,container,attachment\)/);
 assert.match(viewer,/session.video.src=source/);
 assert.match(provider,/active.current\?\.dispose\(\)/);
 assert.match(read('scripts/resources/videojs-layout.mjs'),/ca-video-mini-button/);
});

test('startup and buffering keep the video stage and controls stable without duplicate indicators',()=>{
 const viewer=read('components/viewers/universal-video-viewer.tsx'),css=read('app/styles/phase7.css'),skin=read('scripts/resources/videojs-layout.mjs');
 assert.match(viewer,/!ready&&!failure&&!minimized&&<div className="ca-video-loader" role="status"/);
 assert.match(viewer,/!engineMounted&&!failure&&!minimized&&<div className="ca-video-loading-chrome" aria-hidden="true"/);
 assert.match(viewer,/skin.setAttribute\('data-ca-loading',''\)/);
 assert.match(viewer,/removeAttribute\('data-ca-loading'\);setReady\(true\)/);
 assert.match(viewer,/setEngineMounted\(false\);setRetry/);
 assert.match(css,/\.ca-video-loader\{position:absolute;inset:0;display:grid;place-items:center/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(skin,/:host\(\[data-ca-loading\]\)/);
 assert.match(skin,/\.media-buffering-indicator::before\{display:none\}/);
 assert.match(skin,/:has\(\.media-buffering-indicator\[data-visible\]\) \.video-controls-content\{visibility:visible;opacity:1;pointer-events:auto/);
});

test('file and published player modes share an engine but route independently',()=>{
 const viewer=read('components/viewers/universal-video-viewer.tsx'),watch=read('components/viewers/published-video-watch.tsx'),skin=read('scripts/resources/videojs-layout.mjs');
 assert.match(viewer,/<UniversalVideoViewer \{\.\.\.props\} mode="file"/);
 assert.match(viewer,/skin.setAttribute\('data-ca-mode',mode\)/);
 assert.match(viewer,/mode==='published'&&resumeKey\?bindVideoResume/);
 assert.match(watch,/<UniversalVideoViewer mode="published"/);
 assert.match(watch,/resumeKey=\{key\}/);
 assert.match(skin,/:host\(\[data-ca-mode=file\]\)/);
 assert.match(read('lib/resources/preview-navigation.ts'),/videos\\\/\[\^\/\]\+\\\/view/);
});
test('publication is explicit, rights recorded, revocable and pinned to the verified approved upload',()=>{
 const model=read('lib/resources/published-videos.ts'),api=read('app/api/admin/published-videos/route.ts'),access=read('app/api/resources/[id]/access/route.ts');
 assert.match(model,/u.visibility='shared' AND u.moderation_status='approved'/);
 assert.match(model,/i.state='ready'/);
 assert.match(model,/w.trashed_at IS NOT NULL/);
 assert.match(model,/p.source_hash=v.source_hash AND p.source_key=v.source_key/);
 assert.match(model,/p.state='published'/);
 assert.match(api,/requireAdminCapability\('resources.configure'\)/);
 assert.match(api,/recordAdminAuditEvent/);
 assert.match(access,/query.get\('revision'\)!==publication.source_hash/);
 assert.match(access,/!publication&&row.owner_user_id===identity.id/);
});

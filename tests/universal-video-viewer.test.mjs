import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {configureVideoSkin} from '../scripts/resources/prepare-videojs-assets.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('full and quick video preview use one player without native fallback',()=>{
 const media=read('components/resources/media-surface.tsx'),route=read('components/resources/resource-preview.tsx'),quick=read('components/resources/quick-file-preview.tsx');
 assert.match(media,/kind==='video'\)return <UniversalVideoViewer/);
 assert.doesNotMatch(media,/<video\b/);
 assert.match(route,/if\(video\)return <FullscreenVideoPreview/);
 assert.match(route,/sourceError=\{state.error\}/);
 assert.match(quick,/<MediaSurface source=\{data.source\}/);
 assert.match(read('app/styles/workspace-presentation.css'),/\.ca-pdf-fullscreen,\.ca-video-fullscreen/);
});
test('video playback is lazy, permission-aware and releases resources on removal',()=>{
 const player=read('components/viewers/universal-video-viewer.tsx');
 assert.match(player,/if\(!container\|\|!source\|\|sourceError\)return/);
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
 assert.match(read('public/sw.js'),/url.pathname === "\/viewers\/video\/10\.10\.0-cp1\/player\.js"/);
 assert.match(read('app/api/resources/[id]/access/route.ts'),/Cache-Control':'private, no-store'/);
});

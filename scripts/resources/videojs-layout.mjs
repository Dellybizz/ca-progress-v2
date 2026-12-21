// Version-specific upstream skin adaptation. Keep all Video.js commands,
// tooltips, menus and accessibility wiring; change only their placement and skin.
const compactCss=String.raw`
.media-skin[data-preset=video] .video-controls-content{
 position:absolute;inset:auto 12px 10px;display:grid;
 grid-template-columns:minmax(0,1fr) auto;grid-template-rows:20px minmax(38px,auto);
 align-items:center;gap:2px 8px;padding:0 4px 4px;
 border-radius:10px;background:transparent;color:#fff;box-shadow:none;
 backdrop-filter:none;-webkit-backdrop-filter:none;transform-origin:bottom;
 visibility:visible;
}
.media-skin[data-preset=video] .video-controls-content::after,
.media-skin[data-preset=video] .video-controls-primary::after,
.media-skin[data-preset=video] .video-controls-secondary::after{display:none}
.media-skin[data-preset=video] .video-controls-content:not([data-started]){visibility:visible;opacity:1;pointer-events:auto;translate:none;scale:1;filter:none}
.media-skin[data-preset=video] .video-controls-backdrop:not([data-started]){visibility:visible;opacity:1}
.media-skin[data-preset=video] .video-controls-backdrop{background-image:linear-gradient(to top,#000a,transparent);background-size:100% 115px}
.media-skin[data-preset=video] .video-controls-backdrop::before{display:none}
.media-skin[data-preset=video] .video-controls-primary,
.media-skin[data-preset=video] .video-controls-secondary{
 display:flex;position:static;inset:auto;align-items:center;gap:3px;
 padding:2px;background:rgba(18,22,24,.68);border-radius:9px;box-shadow:none;
 color:#fff;backdrop-filter:none;-webkit-backdrop-filter:none;
 translate:none;scale:1;opacity:1;filter:none;
}
.media-skin[data-preset=video] .video-controls-primary{grid-row:2;grid-column:1;justify-self:start;min-width:0;max-width:100%}
.media-skin[data-preset=video] .video-controls-secondary{grid-row:2;grid-column:2;justify-self:end}
.media-skin[data-preset=video] .ca-video-timeline{grid-column:1/-1;grid-row:1;display:flex;align-items:center;min-width:0;align-self:stretch;padding-inline:2px}
.media-skin[data-preset=video] .ca-video-timeline .video-controls-time-slider{display:flex!important;flex:1;width:100%;min-width:0;height:20px}
.media-skin[data-preset=video] .ca-video-timeline .media-time-slider-chapter-track[data-orientation=horizontal]{height:4px}
.media-skin[data-preset=video] .ca-video-timeline:hover .media-time-slider-chapter-track[data-orientation=horizontal]{height:6px}
.media-skin[data-preset=video] .ca-video-timeline .media-time-slider-thumb{opacity:1;scale:1;width:11px;height:11px;background:var(--media-accent-color,#16845b)}
.media-skin[data-preset=video] .ca-video-timeline .media-slider-fill{background:var(--media-accent-color,#16845b)}
.media-skin[data-preset=video] .video-time-slider-group{display:flex;flex:none;align-items:center;gap:4px;padding:0 6px 0 2px;color:#fff;font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.media-skin[data-preset=video] .video-time-slider-group .video-controls-current-time-value,
.media-skin[data-preset=video] .video-time-slider-group .video-controls-remaining-time-value{display:inline-flex!important;color:inherit;opacity:1}
.media-skin[data-preset=video] :is(.video-controls-primary,.video-controls-secondary) .media-button{width:36px;height:36px;border-radius:7px;background:transparent;color:#fff}
.media-skin[data-preset=video] :is(.video-controls-primary,.video-controls-secondary) .media-button:hover{background:#ffffff24;color:#fff}
.media-skin[data-preset=video] .video-controls-secondary .media-settings-menu-trigger{display:grid!important}
.media-skin[data-preset=video] .video-controls-secondary .media-settings-menu-trigger-label{display:none!important}
.media-skin[data-preset=video] .video-controls-secondary .media-pip-button:not([hidden]){display:grid!important}
.media-skin[data-preset=video] .video-controls-center-play{background:rgba(15,25,22,.76)!important;color:#fff!important;border:1px solid #ffffff38!important;border-radius:18px!important;padding:18px!important}
.media-skin[data-preset=video] .video-controls-center-play:hover{background:var(--media-accent-color,#16845b)!important}
.media-skin[data-preset=video][data-paused] .video-controls-center-play[data-started]:not(:focus-visible){pointer-events:auto!important;opacity:1!important}
/* Preserve the last rendered frame and toolbar during actual media buffering. */
.media-skin[data-preset=video] .media-buffering-indicator[data-visible]{display:grid;place-items:center;place-content:center;z-index:29}
.media-skin[data-preset=video] .media-buffering-indicator::before{display:none}
.media-skin[data-preset=video] .media-buffering-indicator .media-buffering-indicator-spinner-icon{display:none}
.media-skin[data-preset=video] .media-buffering-indicator[data-visible]::after{content:"";display:block;box-sizing:border-box;width:clamp(32px,9cqi,56px);aspect-ratio:1;border-radius:50%;border:3px solid #ffffff40;border-top-color:#fff;border-right-color:#fff;filter:drop-shadow(0 1px 3px #0008);animation:ca-buffer-spin .85s linear infinite}
@keyframes ca-buffer-spin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.media-skin[data-preset=video] .media-buffering-indicator[data-visible]::after{animation:none}}
.media-skin[data-preset=video]:has(.media-buffering-indicator[data-visible]) .video-controls-content{visibility:visible;opacity:1;pointer-events:auto;translate:none;scale:1;filter:none}
:host([data-ca-loading]) .media-skin[data-preset=video] :is(.media-buffering-indicator,.video-controls-center){visibility:hidden!important;opacity:0!important;pointer-events:none!important}
/* File preview: pinned, neutral control dock; published watch keeps the
   more immersive accent and gesture-driven overlay controls. */
:host([data-ca-mode=file]) .media-skin[data-preset=video] .video-controls-content{
 inset:auto 10px 8px;grid-template-rows:16px 38px;padding:4px 10px 3px;
 border:1px solid #ffffff16;border-radius:9px;background:#24272c;
 visibility:visible;opacity:1;pointer-events:auto;translate:none;scale:1;filter:none;
}
:host([data-ca-mode=file]) .media-skin[data-preset=video] :is(.video-controls-primary,.video-controls-secondary){background:transparent;border-radius:4px;padding:0}
:host([data-ca-mode=file]) .media-skin[data-preset=video] .ca-video-timeline .media-slider-fill{background:#dce1e6}
:host([data-ca-mode=file]) .media-skin[data-preset=video] .ca-video-timeline .media-time-slider-thumb{background:#fff}
:host([data-ca-mode=file]) .media-skin[data-preset=video] .video-controls-center-play{border-radius:50%!important;background:#262b30dc!important}
:host([data-ca-mode=file]) .media-skin[data-preset=video] .video-controls-backdrop{background-image:none}
@container (max-width:440px){
 .media-skin[data-preset=video] .video-controls-content{inset:auto 5px 5px;gap:1px 3px;padding-inline:0}
 .media-skin[data-preset=video] :is(.video-controls-primary,.video-controls-secondary) .media-button{width:32px;height:36px}
 .media-skin[data-preset=video] .video-time-slider-group{font-size:11px;gap:2px;padding-inline:2px}
}
@container (max-width:300px){
 .media-skin[data-preset=video] .video-time-slider-group{font-size:10px}
 .media-skin[data-preset=video] :is(.video-controls-primary,.video-controls-secondary) .media-button{width:27px}
}
`;
export function applyCompactVideoLayout(source){
 const primary='<media-controls-group class="video-controls-primary video-controls-compact-primary">';
 const secondary='<media-controls-group class="video-controls-secondary video-controls-top-controls">';
 const oldTime=/<media-controls-group class="video-time-slider-group">[\s\S]*?<\/media-controls-group>/g;
 const matches=[...source.matchAll(oldTime)];
 if(matches.length!==1||!source.includes(primary)||!source.includes(secondary))throw Error('Unexpected Video.js timeline layout');
 const time=matches[0][0];
 const slider=/<media-time-slider class="media-slider media-time-slider video-controls-time-slider">[\s\S]*?<\/media-time-slider>/;
 const seek=time.match(slider)?.[0];
 if(!seek)throw Error('Missing Video.js seek control');
 const readout=time.replace(seek,'<span aria-hidden="true">/</span>').replace('type="remaining" toggle','type="duration"');
 source=source.replace(time,readout).replace(primary,'<div class="ca-video-timeline">'+seek+'</div>'+primary);
 // Captions and settings follow the timeline on the right with PiP/fullscreen.
 const start=source.indexOf('<media-captions-button class="media-button media-captions-button video-controls-captions-button"');
 const end=source.indexOf('</media-controls-group>\n'+secondary,start);
 if(start<0||end<start)throw Error('Missing Video.js settings controls');
 const right=source.slice(start,end);
 source=source.slice(0,start)+source.slice(end);
 source=source.replace(secondary,secondary+right);
 // Toolbar PiP minimizes into the site. Native PiP remains in the context menu.
 const toolbarPip=/<media-pip-button class="media-button media-pip-button" id="([^"]+)">[\s\S]*?<\/media-pip-button>/g;
 const pip=[...source.matchAll(toolbarPip)];
 if(pip.length!==1)throw Error('Unexpected Video.js PiP control');
 source=source.replace(toolbarPip,'<button type="button" class="media-button ca-video-mini-button" aria-label="Minimize player" title="Minimize player"><media-icon name="pip-enter" class="media-button-icon"></media-icon></button>');
 const tooltip=new RegExp('<media-tooltip trigger="'+pip[0][1]+'"[^>]*>[\\s\\S]*?<\\/media-tooltip>','g');
 source=source.replace(tooltip,'');
 const marker='`,N=class extends e';
 if(source.split(marker).length!==2)throw Error('Unexpected Video.js stylesheet layout');
 return source.replace(marker,compactCss+marker);
}

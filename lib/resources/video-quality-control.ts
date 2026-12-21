import type {VideoQuality} from './video-adaptive';

// Attach the control to the persistent skin, including fullscreen and mini-player.
export function bindPlayerQuality(skin:HTMLElement,subscribe:(listener:(quality:VideoQuality|null)=>void)=>()=>void,showOriginal=false){
 const select=document.createElement('select');
 select.className='ca-video-quality-control';select.setAttribute('aria-label','Playback quality');
 select.hidden=true;
 Object.assign(select.style,{font:'inherit',fontSize:'11px',fontWeight:'600',color:'#fff',background:'#24272c',border:'1px solid #ffffff35',borderRadius:'6px',padding:'4px',maxWidth:'78px',minWidth:'58px',height:'32px',cursor:'pointer',flexShrink:'0'});
 let quality:VideoQuality|null=null,signature='';
 select.onchange=()=>quality?.choose(Number(select.value));
 for(const type of ['click','pointerdown','keydown'])select.addEventListener(type,event=>event.stopPropagation());
 let observer:MutationObserver|undefined,frame=0,disposed=false;
 function attach(){
  if(disposed)return;
  const root=skin.shadowRoot;
  if(!root){frame=requestAnimationFrame(attach);return;}
  const group=root.querySelector('.video-controls-secondary');
  if(group){if(!select.isConnected)group.prepend(select);observer?.disconnect();observer=undefined;return;}
  if(!observer){observer=new MutationObserver(attach);observer.observe(root,{childList:true,subtree:true});}
 }
 const unsubscribe=subscribe(value=>{
  quality=value;select.hidden=!showOriginal&&(!value||value.levels.length<2);
  select.style.display=select.hidden?'none':'';
  if(!value||value.levels.length<2){
   if(showOriginal){const label=value?.levels[0]?value.levels[0].height+'p':'Original';const item=document.createElement('option');item.value='-1';item.textContent=label;select.replaceChildren(item);select.value='-1';select.disabled=true;select.title=value?'Only one encoded quality is available':'Original quality — additional resolutions have not been encoded';signature='';}
   return;
  }
  const next=value.levels.map(level=>level.index+':'+level.height).join(',');
  if(next!==signature){
   signature=next;select.replaceChildren();
   const automatic=document.createElement('option');automatic.value='-1';automatic.textContent='Auto';select.append(automatic);
   for(const level of value.levels){const option=document.createElement('option');option.value=String(level.index);option.textContent=level.height+'p';select.append(option);}
  }
  select.value=String(value.selected);select.disabled=Boolean(value.pending);
  const active=value.levels.find(level=>level.index===value.active);
  select.title='Playback quality'+(value.selected===-1&&active?' — Auto ('+active.height+'p)':'');
 });
 attach();
 return ()=>{disposed=true;cancelAnimationFrame(frame);observer?.disconnect();unsubscribe();select.remove();};
}

import {ViewerIcon} from './viewer-icon';

/** Identical single native/fallback fullscreen affordance across viewer types. */
export function ViewerFullscreenButton({active,disabled,onToggle}:{active:boolean;disabled?:boolean;onToggle:()=>void|Promise<void>}){
 const label=active?'Exit full screen':'Enter full screen';
 return <button type="button" className="ca-viewer-fullscreen" aria-label={label} title={label} aria-pressed={active} disabled={disabled&&!active} onClick={()=>void onToggle()}><ViewerIcon name={active?'fullscreenExit':'fullscreen'} size={20}/></button>;
}

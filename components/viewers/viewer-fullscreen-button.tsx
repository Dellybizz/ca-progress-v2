import {ViewerTool} from './viewer-chrome';

/** Identical single native/fallback fullscreen affordance across viewer types. */
export function ViewerFullscreenButton({active,disabled,onToggle}:{active:boolean;disabled?:boolean;onToggle:()=>void|Promise<void>}){
 const label=active?'Exit full screen':'Enter full screen';
 return <ViewerTool className="ca-viewer-fullscreen" label={label} name={active?'fullscreenExit':'fullscreen'} pressed={active} disabled={disabled&&!active} onClick={()=>void onToggle()}/>;
}

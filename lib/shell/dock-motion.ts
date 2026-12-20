// Keep route truth and temporary visual feedback separate. The hidden slider
// remembers its last primary slot; entering/exiting More uses opacity only.
export type DockIndicator={requested:number;index:number;slide:boolean};
export function nextDockIndicator(previous:DockIndicator,requested:number):DockIndicator{
 if(previous.requested===requested)return previous;
 return {requested,index:requested>=0?requested:previous.index,slide:previous.requested>=0&&requested>=0};
}
export type DockIntent={from:string;to:string};
export function visualDockPath(pathname:string,intent:DockIntent|null){
 return intent?.from===pathname?intent.to:pathname;
}
export function isPlainDockClick(event:{defaultPrevented:boolean;button:number;metaKey:boolean;ctrlKey:boolean;shiftKey:boolean;altKey:boolean}){
 return !event.defaultPrevented&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey;
}
export const DOCK_INTENT_TIMEOUT=4000;

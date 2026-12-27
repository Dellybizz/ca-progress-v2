export type SelectionState={keys:string[];anchor:string|null;rangeBase?:string[]};
/** Preserve explicit additive choices while replacing the previous Shift range. */
export function toggleSelection(state:SelectionState,key:string,visible:readonly string[],range=false):SelectionState{
  const keys=state.keys.filter(id=>visible.includes(id));
  if(!visible.includes(key))return{keys,anchor:visible.includes(state.anchor??'')?state.anchor:null,rangeBase:(state.rangeBase??[]).filter(id=>visible.includes(id))};
  const start=visible.indexOf(state.anchor??''),end=visible.indexOf(key);
  if(range&&start>=0){const rangeBase=(state.rangeBase??[]).filter(id=>visible.includes(id));return{keys:[...new Set([...rangeBase,...visible.slice(Math.min(start,end),Math.max(start,end)+1)])],anchor:state.anchor,rangeBase};}
  const next=keys.includes(key)?keys.filter(id=>id!==key):[...keys,key];
  return{keys:next,anchor:key,rangeBase:next.filter(id=>id!==key)};
}


export type CollectionNavigation = {
  key: string; index: number; length: number; columns?: number;
  pageSize?: number; direction?: "ltr" | "rtl";
};

/** The collection owns geometry; focus movement never implicitly selects or activates. */
export function collectionFocusIndex({key,index,length,columns=1,pageSize=columns,direction="ltr"}: CollectionNavigation): number | null {
  if (length <= 0 || index < 0 || index >= length) return null;
  const horizontal = direction === "rtl" ? -1 : 1;
  const step = key === "ArrowLeft" ? -horizontal : key === "ArrowRight" ? horizontal :
    key === "ArrowUp" ? -columns : key === "ArrowDown" ? columns :
    key === "PageUp" ? -pageSize : key === "PageDown" ? pageSize : null;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return step === null ? null : Math.max(0, Math.min(length - 1, index + step));
}

export function collectionTabStop(keys: readonly string[], focused: string | null, selected: readonly string[] = []): string | null {
  return focused && keys.includes(focused) ? focused : keys.find(key => selected.includes(key)) ?? keys[0] ?? null;
}

/** Restart a range at actual focus when the earlier anchor has left the collection. */
export function extendSelectionFrom(state: SelectionState, focused: string, target: string, keys: readonly string[]): SelectionState {
  const base = state.anchor && keys.includes(state.anchor) ? state :
    { keys: [focused], anchor: focused, rangeBase: state.keys.filter(key => key !== focused && keys.includes(key)) };
  return toggleSelection(base, target, keys, true);
}

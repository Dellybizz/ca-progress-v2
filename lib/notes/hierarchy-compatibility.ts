/** Prevent an older editor's HTML fallback from replacing extended graph data. */
export const HIERARCHY_EDITOR_CAPABILITY='hierarchy-node-geometry-v1';
export function requiresHierarchyEditor(value:unknown):boolean{
 if(!value||typeof value!=='object')return false;
 const document=value as {content?:unknown;type?:unknown;attrs?:{data?:unknown};engine?:unknown};
 if(document.type==='diagram'&&typeof document.attrs?.data==='string')try{const model=JSON.parse(document.attrs.data);if(model?.type==='graph'&&Array.isArray(model.nodes)&&model.nodes.some((node:object)=>node&&['width','height','fontSize','textAlign','locked'].some(key=>Object.hasOwn(node,key))))return true;}catch{}
 if(Array.isArray(document.content))return document.content.some(requiresHierarchyEditor);
 return document.content!==undefined&&requiresHierarchyEditor(document.content);
}
export function hierarchyWriteNeedsReload(previous:unknown,capabilities:unknown){return requiresHierarchyEditor(previous)&&(!Array.isArray(capabilities)||!capabilities.includes(HIERARCHY_EDITOR_CAPABILITY));}

/** Older clients cannot flatten independent accounts or discard calculation membership. */
export const ACCOUNTING_EDITOR_CAPABILITY='accounting-workings-v1';
export function requiresAccountingEditor(value:unknown):boolean{
 if(!value||typeof value!=='object')return false;
 const n=value as {type?:unknown;attrs?:Record<string,unknown>;content?:unknown};
 if(n.type==='account'||n.attrs&&(n.attrs.caTotal||n.attrs.caSection||n.attrs.caColRole))return true;
 if(typeof n.attrs?.caFormat==='string')try{if(JSON.parse(n.attrs.caFormat).workings===1)return true;}catch{}
 return Array.isArray(n.content)?n.content.some(requiresAccountingEditor):requiresAccountingEditor(n.content);
}
export function accountingWriteNeedsReload(previous:unknown,capabilities:unknown){return requiresAccountingEditor(previous)&&(!Array.isArray(capabilities)||!capabilities.includes(ACCOUNTING_EDITOR_CAPABILITY));}

export const WORKING_NOTES_CAPABILITY='linked-working-notes-v1';
export function requiresWorkingNotesEditor(value:unknown):boolean{if(!value||typeof value!=='object')return false;const n=value as {type?:unknown;attrs?:{workingTarget?:unknown};content?:unknown};return n.type==='workingNote'||!!n.attrs?.workingTarget||(Array.isArray(n.content)?n.content.some(requiresWorkingNotesEditor):requiresWorkingNotesEditor(n.content));}
export function workingNotesWriteNeedsReload(previous:unknown,capabilities:unknown){return requiresWorkingNotesEditor(previous)&&(!Array.isArray(capabilities)||!capabilities.includes(WORKING_NOTES_CAPABILITY));}

/** Clients that do not understand placement must not flatten positioned objects. */
export const OBJECT_MANIPULATION_CAPABILITY='object-placement-v2';
export function requiresObjectManipulation(value:unknown):boolean{if(!value||typeof value!=='object')return false;const n=value as {type?:string;attrs?:Record<string,unknown>;content?:unknown};if(n.attrs&&(n.attrs.caPosition!=null||n.attrs.caScale!=null||n.attrs.caAspect!=null||n.type==='account'&&n.attrs.caWidth!=null))return true;return Array.isArray(n.content)?n.content.some(requiresObjectManipulation):requiresObjectManipulation(n.content);}
export function objectManipulationWriteNeedsReload(previous:unknown,capabilities:unknown){return requiresObjectManipulation(previous)&&(!Array.isArray(capabilities)||!capabilities.includes(OBJECT_MANIPULATION_CAPABILITY));}

export const DENSE_INK_CAPABILITY='dense-ink-v2';
export function denseInkWriteNeedsReload(previous:unknown,capabilities:unknown){
 if(Array.isArray(capabilities)&&capabilities.includes(DENSE_INK_CAPABILITY))return false;
 function hasPackedInk(value:unknown):boolean{
  if(!value||typeof value!=='object')return false;
  const node=value as {type?:string;attrs?:{data?:unknown};content?:unknown};
  if(node.type==='ink'&&typeof node.attrs?.data==='string'&&/^\s*\{\s*"version"\s*:\s*2[,}]/.test(node.attrs.data))return true;
  return Array.isArray(node.content)?node.content.some(hasPackedInk):hasPackedInk(node.content);
 }
 return hasPackedInk(previous);
}

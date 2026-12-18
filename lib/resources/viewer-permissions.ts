/** Capabilities are granted only from a verified owner decision. Unknown is view-only. */
export function viewerPermissions(isOwner:unknown){
 const owned=isOwner===true;
 return {canEdit:owned,canDownload:owned,canPrint:owned,canCopy:owned,canOpenExternal:owned,canOpenLocal:owned};
}
export function isFileOwner(ownerId:unknown,viewerId:unknown){
 return typeof ownerId==='string'&&ownerId.length>0&&ownerId===viewerId;
}
/** EmbedPDF readOnly alone leaves downloads/printing enabled. Restrict those separately. */
export function pdfViewerRestrictions(isOwner:unknown):{readOnly:boolean;features:Record<string,boolean>}{
 const p=viewerPermissions(isOwner);
 return {readOnly:!p.canEdit,features:p.canEdit?{}:{
  'documents.download':false,'documents.print':false,'documents.open':false,
  'documents.tabs':false,'text.copy':false,snapshots:false,attachments:false,
 }};
}

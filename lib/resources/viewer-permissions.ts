/** Capabilities are granted only from a verified owner decision. Unknown is view-only. */
export function viewerPermissions(isOwner:unknown){
 const owned=isOwner===true;
 return {canEdit:owned,canDownload:owned,canShare:owned,canPrint:owned,canCopy:owned,canOpenExternal:owned,canOpenLocal:owned};
}
export function isFileOwner(ownerId:unknown,viewerId:unknown){
 return typeof ownerId==='string'&&ownerId.length>0&&ownerId===viewerId;
}
/** Single-file CA Progress reader/editor. Unknown ownership never grants tools. */
export function pdfViewerRestrictions(isOwner:unknown):{readOnly:boolean;features:Record<string,boolean>;scope?:string[];notAllowed:'hide'}{
 const p=viewerPermissions(isOwner);
 // Opening arbitrary files and running unrelated document tabs belong in My Files.
 const common={'documents.open':false,'documents.tabs':false,measurement:false,redaction:false,'forms.building':false,snapshots:false};
 if(p.canEdit)return {readOnly:false,notAllowed:'hide',features:common};
 return {readOnly:true,notAllowed:'hide',features:{
  ...common,annotations:false,shapes:false,stamps:false,comments:false,forms:false,signatures:false,
  pages:false,attachments:false,'outline.editing':false,
  'documents.download':false,'documents.print':false,'text.copy':false,
 },scope:['doc.open','doc.render','doc.text.select','doc.text.search','doc.annotate.read','doc.forms.read']};
}

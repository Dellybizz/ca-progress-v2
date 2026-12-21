/** Native PiP is a view of the same authorized HTMLVideoElement, not another player. */
export function isVideoInPictureInPicture(video:HTMLVideoElement,doc:Pick<Document,'pictureInPictureElement'>){
 return doc.pictureInPictureElement===video||
  (video as HTMLVideoElement&{webkitPresentationMode?:string}).webkitPresentationMode==='picture-in-picture';
}

// Blob source stays valid for a minimized session until its final disposal.
const retained=new Set<string>(),pending=new Set<string>();
export function retainVideoSource(source:string){if(source.startsWith('blob:'))retained.add(source);}
export function revokePreviewSource(source:string){
 if(retained.has(source)){pending.add(source);return;}
 URL.revokeObjectURL(source);
}
export function releaseVideoSource(source:string){
 retained.delete(source);
 if(pending.delete(source))URL.revokeObjectURL(source);
}

/** Native PiP is a view of the same authorized HTMLVideoElement, not another player. */
export function isVideoInPictureInPicture(video:HTMLVideoElement,doc:Pick<Document,'pictureInPictureElement'>){
 return doc.pictureInPictureElement===video||
  (video as HTMLVideoElement&{webkitPresentationMode?:string}).webkitPresentationMode==='picture-in-picture';
}

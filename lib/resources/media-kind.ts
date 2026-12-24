export const WORD_PREVIEW_MAX_BYTES=10*1024*1024;
export function isDocxMime(mime:string){return mime.split(';')[0].trim().toLowerCase()==='application/vnd.openxmlformats-officedocument.wordprocessingml.document';}
export function isSpreadsheetMime(mime:string){return ['application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.oasis.opendocument.spreadsheet','text/csv'].includes(mime.split(';')[0].trim().toLowerCase());}
export function mediaKind(mime:string){const type=mime.split(';')[0].trim().toLowerCase();return type==='application/pdf'?'pdf':/^image\/(jpeg|png|webp|gif|avif)$/.test(type)?'image':/^video\/(mp4|webm)$/.test(type)?'video':'other';}
/** One byte range only; malformed/unsatisfiable ranges fail closed. */
export function mediaRange(value:string|null,size:number):{offset:number;length:number}|null|false {
 if(!value)return null;const match=/^bytes=(\d*)-(\d*)$/.exec(value);if(!match||!size||!match[1]&&!match[2])return false;
 let start:number,end:number;if(!match[1]){const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return false;start=Math.max(0,size-suffix);end=size-1;}else{start=Number(match[1]);end=match[2]?Number(match[2]):size-1;}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return false;end=Math.min(size-1,end);return {offset:start,length:end-start+1};
}


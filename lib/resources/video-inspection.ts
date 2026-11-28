/** Container identification only; the playback decoder determines codec support. */
export function inspectVideoHeader(bytes:Uint8Array,extension:string,total=bytes.length){
 const text=(a:number,b:number)=>new TextDecoder('latin1').decode(bytes.subarray(a,b));
 if(extension==='mp4'){
  if(bytes.length<24||text(4,8)!=='ftyp')throw Error('MP4 container header is invalid.');
  const size=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0);
  if(size<16||size>bytes.length||size>total||size%4!==0)throw Error('MP4 file type box is invalid.');
  const brands=[text(8,12)];for(let at=16;at+4<=size;at+=4)brands.push(text(at,at+4));
  if(!brands.some(brand=>/^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash)$/.test(brand)))throw Error('Unsupported MP4 container brand.');return;
 }
 if(extension==='webm'){
  if(bytes.length<12||![26,69,223,163].every((v,i)=>bytes[i]===v)||!text(0,Math.min(bytes.length,4096)).includes('webm'))throw Error('WebM container header is invalid.');return;
 }
 throw Error('Unsupported video container.');
}

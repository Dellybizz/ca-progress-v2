/** Normalize PDF text consistently for page search and the rendered text layer. */
export function normalizePdfSearch(source:string,trackOffsets=true){
 let text='';
 const offsets:number[]=[];
 // Most searchable accounting text is ASCII. Indexing does not need source offsets.
 if(!trackOffsets&&/^[\x00-\x7f]*$/.test(source)){
  return {text:source.toLowerCase().replace(/\s+/g,' ').trim(),offsets};
 }
 for(let index=0;index<source.length;){
  const char=String.fromCodePoint(source.codePointAt(index)!);
  for(const value of char.normalize('NFKD').toLowerCase()){
   if(/[\u00ad\u200b\u200c\u200d\ufeff]/u.test(value))continue;
   if(/\s/u.test(value)){
    if(!text||text.endsWith(' '))continue;
    text+=' ';if(trackOffsets)offsets.push(index);continue;
   }
   text+=value;
   if(trackOffsets)for(let unit=0;unit<value.length;unit++)offsets.push(index);
  }
  index+=char.length;
 }
 return {text:text.trimEnd(),offsets};
}

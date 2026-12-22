// Bounded compound-file envelope verification for the read-only SheetJS XLS parser.
// MS-CFB header, FAT and directory structures. No BIFF formula or macro execution.
const END=0xfffffffe,FREE=0xffffffff,FAT=0xfffffffd,DIF=0xfffffffc;
const signature=[208,207,17,224,161,177,26,225];
export function inspectXls(bytes:Uint8Array){
 const fail=(reason:string):never=>{throw Error('XLS inspection: '+reason);};
 if(bytes.length<1536||bytes.length>10*1024*1024||!signature.every((b,i)=>bytes[i]===b))fail('invalid compound file size or signature.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=(p:number)=>view.getUint16(p,true),u32=(p:number)=>view.getUint32(p,true);
 const version=u16(26),shift=u16(30),sector=2**shift;
 if(!((version===3&&shift===9)||(version===4&&shift===12))||u16(28)!==0xfffe||u16(32)!==6||u32(56)!==4096||bytes.length%sector)fail('invalid compound header.');
 const total=bytes.length/sector-1,per=sector/4;
 const valid=(id:number)=>Number.isInteger(id)&&id>=0&&id<total;
 const offset=(id:number)=>{if(!valid(id))fail('sector outside file.');return (id+1)*sector;};
 const fatCount=u32(44),difCount=u32(72),fatSectors:number[]=[],used=new Set<number>();
 if(!fatCount||fatCount>Math.ceil(total/per)||difCount>Math.ceil(fatCount/(per-1)))fail('allocation limits exceeded.');
 const claim=(id:number)=>{if(!valid(id)||used.has(id))fail('repeated or invalid sector.');used.add(id);};
 const addFat=(id:number)=>{if(id===FREE)return;claim(id);fatSectors.push(id);if(fatSectors.length>fatCount)fail('too many FAT sectors.');};
 for(let i=0;i<109;i++)addFat(u32(76+i*4));
 let dif=u32(68);const difSectors:number[]=[];
 for(let i=0;i<difCount;i++){claim(dif);difSectors.push(dif);const at=offset(dif);for(let j=0;j<per-1;j++)addFat(u32(at+j*4));dif=u32(at+sector-4);}
 if(dif!==END&&dif!==FREE||fatSectors.length!==fatCount)fail('incomplete allocation table.');
 const fat=new Uint32Array(fatCount*per);fatSectors.forEach((s,i)=>{const at=offset(s);for(let j=0;j<per;j++)fat[i*per+j]=u32(at+j*4);});
 if(fat.length<total||fatSectors.some(s=>fat[s]!==FAT)||difSectors.some(s=>fat[s]!==DIF))fail('invalid allocation map.');
 function chain(start:number,count?:number){const ids:number[]=[];let id=start;
  while(id!==END){claim(id);ids.push(id);if(ids.length>total||count!==undefined&&ids.length>count)fail('stream chain exceeds declared size.');id=fat[id];}
  if(count!==undefined&&ids.length!==count)fail('truncated stream chain.');return ids;
 }
 const directory=chain(u32(48),version===4?u32(40):undefined);if(!directory.length||directory.length*(sector/128)>8192)fail('directory exceeds preview budget.');
 type Entry={name:string;type:number;start:number;size:number;left:number;right:number;child:number};
 const entries:Entry[]=[];
 for(const d of directory){const at=offset(d);for(let p=at;p<at+sector;p+=128){
  const type=bytes[p+66],nameLen=u16(p+64);if(type===0){entries.push({name:'',type,start:END,size:0,left:FREE,right:FREE,child:FREE});continue;}
  if(![1,2,5].includes(type)||nameLen<2||nameLen>64||nameLen%2||u16(p+nameLen-2)!==0)fail('invalid directory entry.');
  const name=new TextDecoder('utf-16le',{fatal:true}).decode(bytes.subarray(p,p+nameLen-2));const size=u32(p+120);
  if(u32(p+124)!==0||size>bytes.length)fail('invalid stream length.');
  if(/(?:^|[^a-z])(?:vba|_vba_project|macros?|objectpool|ole10native|encryptedpackage|encryptioninfo|activex|embeddedobject)(?:$|[^a-z])/i.test(name)||/^(?:_VBA_PROJECT_CUR|PROJECTwm|PROJECT|dir)$/i.test(name))fail('active, embedded or encrypted content is not supported.');
  entries.push({name,type,start:u32(p+116),size,left:u32(p+68),right:u32(p+72),child:u32(p+76)});
 }}
 const root=entries[0];if(root?.type!==5||entries.slice(1).some(e=>e.type===5))fail('root entry is invalid.');
 // Reject cycles and invalid directory references before the downstream CFB parser sees them.
 const visited=new Set<number>([0]),stack=[root.child];while(stack.length){const i=stack.pop()!;if(i===FREE)continue;if(i>=entries.length||visited.has(i)||entries[i].type===0)fail('invalid directory tree.');visited.add(i);const e=entries[i];stack.push(e.left,e.right);if(e.type===1)stack.push(e.child);else if(e.child!==FREE)fail('stream contains a child.');}
 if(entries.some((e,i)=>e.type!==0&&!visited.has(i)))fail('orphaned directory object.');
 const miniFatCount=u32(64),miniFatSectors=miniFatCount?chain(u32(60),miniFatCount):[];if(!miniFatCount&&u32(60)!==END&&u32(60)!==FREE)fail('invalid mini FAT.');
 const miniFat=new Uint32Array(miniFatSectors.length*per);miniFatSectors.forEach((s,i)=>{const at=offset(s);for(let j=0;j<per;j++)miniFat[i*per+j]=u32(at+j*4);});
 const rootSectors=root.size?chain(root.start,Math.ceil(root.size/sector)):[];const miniUsed=new Set<number>();
 function readEntry(entry:Entry){
  if(!entry.size){if(entry.start!==END&&entry.start!==FREE)fail('invalid empty stream.');return new Uint8Array();}
  const out=new Uint8Array(entry.size);
  if(entry.size>=4096){const ids=chain(entry.start,Math.ceil(entry.size/sector));let pos=0;for(const id of ids){const n=Math.min(sector,entry.size-pos);out.set(bytes.subarray(offset(id),offset(id)+n),pos);pos+=n;}}
  else{let id=entry.start,pos=0;const count=Math.ceil(entry.size/64);
   for(let i=0;i<count;i++){if(id>=miniFat.length||id*64+64>Math.ceil(root.size/64)*64||miniUsed.has(id))fail('invalid mini stream chain.');miniUsed.add(id);const absolute=id*64,location=offset(rootSectors[Math.floor(absolute/sector)])+absolute%sector,n=Math.min(64,entry.size-pos);out.set(bytes.subarray(location,location+n),pos);pos+=n;id=miniFat[id];}
   if(id!==END)fail('mini stream exceeds length.');
  }return out;
 }
 let workbook:Uint8Array|undefined;
 for(const e of entries){if(e.type!==2)continue;const content=readEntry(e);if(/^Workbook$|^Book$/i.test(e.name)){if(workbook)fail('multiple workbook streams.');workbook=content;}}
 if(!workbook||workbook.length<8)fail('workbook stream missing.');
 const data=workbook!,biff=new DataView(data.buffer,data.byteOffset,data.byteLength);let at=0,worksheet=false;
 // Global BIFF substream records. Reject encrypted and macro/VB module sheets.
 while(at+4<=data.length){const type=biff.getUint16(at,true),length=biff.getUint16(at+2,true);at+=4;if(at+length>data.length)fail('truncated BIFF record.');
  if(at===4&&(![0x0809,0x0409,0x0209,0x0009].includes(type)||length<4||biff.getUint16(at+2,true)!==5))fail('not an Excel workbook globals stream.');
  if(type===0x002f)fail('encrypted workbook.');if(type===0x0085){if(length<6)fail('invalid sheet record.');const kind=data[at+5];if(kind===1||kind===6)fail('macro or VB module sheet.');if(kind===0)worksheet=true;}if(type===0x000a)break;at+=length;
 }
 if(!worksheet)fail('no ordinary worksheet found.');
}

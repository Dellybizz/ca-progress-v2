const appOrigins=new Set(["https://caprogress.in","https://caprogress.zanisheluxe.in","https://ca-progress-v2.habeebaasif622.workers.dev"]);
let applicationOrigin;
let runtime;
const getRuntime=()=>runtime??=import('./0.91.0/docx.mjs');
const canvas=document.querySelector('canvas');
let viewer;
let busy=false;
let opened=false;
let complete=true;
const emit=message=>window.parent.postMessage(message,applicationOrigin);
function state(){
 emit({type:'ca-word-state',page:viewer.currentPage+1,total:viewer.pageCount,zoom:Math.round(viewer.getScale()*100),complete});
}
window.addEventListener('message',async event=>{
 if(event.source!==window.parent||!appOrigins.has(event.origin)||applicationOrigin&&event.origin!==applicationOrigin)return;
 applicationOrigin=event.origin;
 const data=event.data;
 if(data?.type==='ca-word-theme'&&(data.theme==='light'||data.theme==='dark')){
  document.documentElement.dataset.theme=data.theme;
  return;
 }
 if(data?.type==='ca-word-ping'){
  emit({type:'ca-word-ready'});
  void getRuntime().catch(()=>{runtime=undefined;});
  return;
 }
 if(busy||data?.type!=='ca-word-open'&&data?.type!=='ca-word-tool')return;
 busy=true;
 try{
  if(data.type==='ca-word-open'){
   if(viewer)return;
   if(!(data.buffer instanceof ArrayBuffer)||!data.buffer.byteLength||data.buffer.byteLength>10*1024*1024)throw Error('Invalid document bytes');
   emit({type:'ca-word-accepted'});
   const adapter=data.format==='doc'
    ?import('./0.91.0/legacy/doc.mjs').then(({legacyDoc})=>({legacyDoc}))
    :data.format==='odt'
     ?import('./0.91.0/opendocument/odt.mjs').then(({odt})=>({odt}))
     :{};
   const [{DocxViewer},options]=await Promise.all([getRuntime(),adapter]);
   viewer=new DocxViewer(canvas,{
    ...options,
    progressiveLayout:data.format==='docx',
    onPageChange(_page,_total,layoutComplete){
     complete=layoutComplete!==false;
     if(opened)state();
    },
   });
   await viewer.load(data.buffer);
   if(!viewer.pageCount)throw Error('Document contains no pages');
   await viewer.fitPage();
   opened=true;
  }else{
   if(!viewer)return;
   if(data.tool==='previous')await viewer.prevPage();
   else if(data.tool==='next')await viewer.nextPage();
   else if(data.tool==='fit')await viewer.fitPage();
   else if(data.tool==='zoom'&&Number.isFinite(data.value))await viewer.setScale(Math.max(.5,Math.min(2,data.value/100)));
  }
  state();
 }catch{
  emit({type:'ca-word-error'});
 }finally{busy=false;}
});
window.addEventListener('pagehide',()=>viewer?.destroy(),{once:true});

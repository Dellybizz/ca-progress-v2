// This document is deliberately sandboxed with an opaque origin. It cannot
// access CA Progress session storage, API requests, or the parent DOM.
let opened=false,owner=false;
const parentOrigin=new URL(document.referrer).origin;
const send=(type,extra={})=>parent.postMessage({type,...extra},parentOrigin);
window.addEventListener('message',event=>{
 if(event.source!==parent||event.origin!==parentOrigin)return;
 const message=event.data;
 if(message?.type==='ca-sheet-theme'){document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';document.documentElement.style.zoom=String(Math.max(50,Math.min(200,Number(message.zoom)||100))/100);return;}
 if(opened||message?.type!=='ca-sheet-open'||!(message.buffer instanceof ArrayBuffer))return;
 opened=true;owner=message.owner===true;
 document.documentElement.dataset.theme=message.theme==='dark'?'dark':'light';
 try{
  if(!window.XLSX||!window.jspreadsheet)throw Error('Spreadsheet engine could not load.');
  const {worksheets,limited,details}=window.caSpreadsheetWorkbookOptions(window.XLSX,message.buffer,message.format);
  const host=document.getElementById('grid');
  const formula=document.getElementById('formula-value'),address=document.getElementById('formula-address');
  let instances=[];
  host.addEventListener('click',event=>{if(event.target.closest('.jtabs-headers')){address.textContent='—';formula.textContent='';}});
  instances=window.jspreadsheet(host,{worksheets,tabs:true,toolbar:false,about:false,allowExport:false,autoIncrement:false,parseFormulas:false,parseHTML:false,contextMenu:()=>[],onbeforepaste:()=>false,onselection:(instance,x,y)=>{
   const index=instances.indexOf(instance);
   if(index<0||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0)return;
   const key=window.XLSX.utils.encode_cell({r:y,c:x});
   address.textContent=key;
   formula.textContent=details[index]?.formulas[key]??worksheets[index]?.data[y]?.[x]??'';
  },onload:()=>{
   // CE's native tabs normally include an add button. Disable creation in its
   // native tab instance rather than rebuilding tabs or spreadsheet selection.
   if(host.tabs?.options)host.tabs.options.allowCreate=false;
   send('ca-sheet-ready',{limited});
  }});
 }catch(error){send('ca-sheet-error',{message:error instanceof Error?error.message:'Spreadsheet could not load.'});}
});
document.addEventListener('copy',event=>{if(!owner){event.preventDefault();event.stopImmediatePropagation();}},true);
document.addEventListener('keydown',event=>{if(!owner&&(event.ctrlKey||event.metaKey)&&['c','x','s','p'].includes(event.key.toLowerCase())){event.preventDefault();event.stopImmediatePropagation();}},true);

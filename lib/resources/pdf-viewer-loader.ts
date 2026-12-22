// Warm the self-hosted viewer independently of protected file metadata. Never
// fetch document bytes here; only public application code is preloaded.
export const pdfViewerModule='/viewers/pdf/3.6.0-cp-pointer1/embedpdf.js';
let pending:Promise<void>|undefined;
export function loadPdfViewer(){
 if(!pending){
  pending=import(/* webpackIgnore: true */ pdfViewerModule).then(()=>customElements.whenDefined('embedpdf-viewer')).then(()=>undefined).catch(error=>{pending=undefined;throw error;});
 }
 return pending;
}
export function warmPdfViewer(){void loadPdfViewer().catch(()=>{});}

// Start the public WASM transfer as soon as a PDF is deliberately opened, while
// the protected metadata request runs. The browser/service worker can reuse it.
// Do not fetch the 7.6 MB engine on every incidental file-card hover.
export const pdfViewerWasm='/viewers/pdf/3.6.0-cp-pointer1/embedpdf.wasm';
let runtimePending:Promise<void>|undefined;
export function warmPdfRuntime(){
 warmPdfViewer();
 if(!runtimePending){
  runtimePending=fetch(pdfViewerWasm,{cache:'force-cache',credentials:'same-origin'})
   .then(response=>{if(!response.ok)throw Error('PDF runtime unavailable');return response.arrayBuffer();})
   .then(()=>undefined)
   .catch(()=>{runtimePending=undefined;});
 }
}

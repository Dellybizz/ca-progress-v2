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

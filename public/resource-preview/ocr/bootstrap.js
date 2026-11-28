/* Feed the bundled language model to the OCR worker without a binary URL. */
importScripts('./english-model.js');
const originalFetch=self.fetch.bind(self);
const languageUrl=new URL('eng.traineddata.gz',self.location.href).href;
const language=Uint8Array.from(atob(self.CaProgressOcrEnglish),char=>char.charCodeAt(0));
delete self.CaProgressOcrEnglish;
self.fetch=(request,options)=>{
 const url=typeof request==='string'?request:request.url;
 return url===languageUrl?Promise.resolve(new Response(language)):originalFetch(request,options);
};
importScripts('./worker.min.js');
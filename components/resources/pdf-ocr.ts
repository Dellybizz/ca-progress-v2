import {normalizePdfSearch} from './pdf-search';

export type OcrBox={left:number;top:number;width:number;height:number};
export type OcrText={text:string;spans:{start:number;end:number;box:OcrBox}[]};
type Word={text:string;box:OcrBox};
type WorkerApi={
 recognize(canvas:HTMLCanvasElement,options:object,output:object):Promise<{data:{tsv:string|null}}>;
 terminate():Promise<unknown>;
};
type TesseractApi={createWorker(language:string,mode:number,options:Record<string,unknown>):Promise<WorkerApi>};
const assetPath='/resource-preview/ocr/';
let engine:Promise<TesseractApi>|undefined;
export async function createPdfOcr(){
 engine??=new Promise<TesseractApi>((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=assetPath+'tesseract.min.js';
  script.onload=()=>{
   script.remove();
   const api=(window as typeof window&{Tesseract?:TesseractApi}).Tesseract;
   if(api)resolve(api);else reject(Error('OCR engine unavailable'));
  };
  script.onerror=()=>{script.remove();reject(Error('OCR asset unavailable'));};
  document.head.append(script);
 }).catch(error=>{engine=undefined;throw error;});
 const api=await engine;
 const path=location.origin+assetPath;
 return new Promise<WorkerApi>((resolve,reject)=>{
  api.createWorker('eng',1,{
   workerPath:path+'bootstrap.js',
   corePath:path,
   langPath:path,
   cacheMethod:'none',
   workerBlobURL:false,
   errorHandler:reject,
  }).then(resolve,reject);
 });
}

export async function readOcrWords(worker:WorkerApi,canvas:HTMLCanvasElement){
 const {data}=await worker.recognize(canvas,{}, {tsv:true,text:false});
 const words:Word[]=[];
 for(const row of data.tsv?.split('\n')??[]){
  const fields=row.split('\t');
  if(fields[0]!=='5'||!fields[11]?.trim())continue;
  const [left,top,width,height]=fields.slice(6,10).map(Number);
  if(!width||!height)continue;
  words.push({text:fields[11],box:{left:left/canvas.width,top:top/canvas.height,width:width/canvas.width,height:height/canvas.height}});
 }
 return indexOcrWords(words);
}

function indexOcrWords(words:Word[]):OcrText{
 let text='';
 const spans=words.map(word=>{
  if(text)text+=' ';
  const start=text.length;
  text+=normalizePdfSearch(word.text).text;
  return {start,end:text.length,box:word.box};
 });
 return {text,spans};
}

export function findOcrBoxes({text,spans}:OcrText,term:string){
 const boxes:OcrBox[][]=[];
 if(!term)return boxes;
 let first=0;
 for(let start=text.indexOf(term);start>=0;start=text.indexOf(term,start+term.length)){
  while(first<spans.length&&spans[first].end<=start)first++;
  const match:OcrBox[]=[];
  for(let i=first;i<spans.length&&spans[i].start<start+term.length;i++)match.push(spans[i].box);
  boxes.push(match);
 }
 return boxes;
}

export function rotateOcrBox(box:OcrBox,rotation:number){
 const {left,top,width,height}=box;
 if(rotation===90)return {left:1-top-height,top:left,width:height,height:width};
 if(rotation===180)return {left:1-left-width,top:1-top-height,width,height};
 if(rotation===270)return {left:top,top:1-left-width,width:height,height:width};
 return box;
}

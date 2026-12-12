import type {NoteLayout} from './structured-document';
export type PaperLines={style:'plain'|'ruled'|'narrow'|'squared'|'dotted';spacing:number;color:string;opacity:number;marginLine:boolean;print:boolean};
export const DEFAULT_PAPER_LINES:PaperLines={style:'plain',spacing:8,color:'#94a3b8',opacity:35,marginLine:false,print:false};
const REGISTER_PAPER_LINES:PaperLines={...DEFAULT_PAPER_LINES,style:'ruled',color:'#64748b',opacity:48,marginLine:true,print:true};
export function defaultPaperLines(layout:Pick<NoteLayout,'mode'>){
 return layout.mode==='page'?REGISTER_PAPER_LINES:DEFAULT_PAPER_LINES;
}
export function validPaperLines(value:unknown):value is PaperLines{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const p=value as PaperLines;
 return Object.keys(p).every(k=>['style','spacing','color','opacity','marginLine','print'].includes(k))&&['plain','ruled','narrow','squared','dotted'].includes(p.style)&&Number.isFinite(p.spacing)&&p.spacing>=4&&p.spacing<=14&&/^#[0-9a-f]{6}$/i.test(p.color)&&Number.isInteger(p.opacity)&&p.opacity>=10&&p.opacity<=80&&typeof p.marginLine==='boolean'&&typeof p.print==='boolean';
}
export function paperLinesFor(layout:NoteLayout,page:number):PaperLines{
 const paper=layout.pageLines?.[String(page)]??layout.lines??defaultPaperLines(layout);
 const grid=notebookGrid(layout);
 return grid&&isNotebookPaper(paper)&&paper.spacing!==grid.spacing?{...paper,spacing:grid.spacing}:paper;
}
/** Values are validated before use in CSS or SVG. */
export function paperBackground(p:PaperLines){
 if(!validPaperLines(p))throw Error('Invalid paper lines.');
 const size=Math.round(p.spacing*96/25.4),ink=p.color,opacity=p.opacity/100;
 const mark=p.style==='dotted'?`<circle cx="1" cy="1" r="0.8" fill="${ink}" fill-opacity="${opacity}"/>`:p.style==='plain'?'':`<path d="M0 ${size-.5}H${size}${p.style==='squared'?`M${size-.5} 0V${size}`:''}" fill="none" stroke="${ink}" stroke-opacity="${opacity}" stroke-width="0.7"/>`;
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${mark}</svg>`;
 return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
const isNotebookPaper=(paper:PaperLines)=>paper.style==='ruled'||paper.style==='narrow';
function notebookGrid(layout:NoteLayout){
 const paper=layout.lines??defaultPaperLines(layout);
 return isNotebookPaper(paper)?paper:Object.values(layout.pageLines??{}).find(isNotebookPaper);
}
export function notebookLineStep(layout:NoteLayout){
 const grid=notebookGrid(layout);
 return grid?Math.round(grid.spacing*96/25.4):0;
}
export const PAGE_GAP=20;
export function registerGeometry(width:number,height:number,margin:number){const unit=96/25.4;return {width:width*unit,height:height*unit,margin:margin*unit,innerWidth:(width-2*margin)*unit,innerHeight:(height-2*margin)*unit,stride:width*unit+PAGE_GAP};}
export function pageCountFromWidth(scrollWidth:number,innerWidth:number,stride:number){return Math.max(1,1+Math.ceil(Math.max(0,scrollWidth-innerWidth-2)/stride));}
export function spreadStart(page:number,spread:number){return Math.floor((page-1)/spread)*spread+1;}

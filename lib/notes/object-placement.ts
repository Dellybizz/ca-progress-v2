 'use client';
import {pageCountFromWidth} from './page-paper';
import {clamp,freePosition,type FreePosition} from './manipulation';
export function paperMetrics(root:HTMLElement){const css=getComputedStyle(root),margin=parseFloat(css.getPropertyValue('--register-margin'))||0,innerWidth=parseFloat(css.getPropertyValue('--register-inner-width'))||root.clientWidth,innerHeight=parseFloat(css.getPropertyValue('--register-inner-height'))||root.clientHeight,width=parseFloat(css.getPropertyValue('--register-width'))||innerWidth,height=parseFloat(css.getPropertyValue('--register-height'))||innerHeight,stride=parseFloat(css.getPropertyValue('--register-stride'))||width;return {margin,innerWidth,innerHeight,width,height,stride};}
export function registerPageOffset(root:HTMLElement,page:number){
 const {stride,height,width}=paperMetrics(root),index=page-1;
 return root.closest('[data-stacked-register=true]')
  ? {x:index%2*stride,y:Math.floor(index/2)*(height+stride-width)}
  : {x:index*stride,y:0};
}
export function registerPageAt(root:HTMLElement,x:number,y:number){
 const {stride,height,width}=paperMetrics(root);
 if(!root.closest('[data-stacked-register=true]'))return Math.max(1,Math.floor(x/stride)+1);
 return Math.max(0,Math.floor(y/(height+stride-width)))*2+clamp(Math.floor(x/stride),0,1)+1;
}
export function notebookPitch(root:HTMLElement){
 return parseFloat(getComputedStyle(root).getPropertyValue('--note-line-step'))||0;
}
export function snapFormatY(root:HTMLElement,y:number,maxY:number){
 const pitch=notebookPitch(root);
 if(!pitch)return clamp(y,0,maxY);
 const {margin}=paperMetrics(root);
 const first=Math.ceil(-margin/pitch),last=Math.floor((maxY-margin)/pitch);
 return margin+clamp(Math.round((y-margin)/pitch),Math.min(first,last),Math.max(first,last))*pitch;
}
export function pagePosition(value:unknown,root:HTMLElement):FreePosition|null{const p=freePosition(value);if(!p)return null;const {margin}=paperMetrics(root);return p.version===2?p:{...p,version:2,x:p.x+margin,y:p.y+margin};}
export function formatPlacementHeight(dom:HTMLElement,root:HTMLElement){const g=paperMetrics(root);const caption=Number(dom.dataset.noteCaptionHeight)||0,tables=dom.matches('table')?[dom]:Array.from(dom.querySelectorAll('table')),natural=tables.length?Math.max(...tables.map(table=>Array.from(table.querySelectorAll('tr')).reduce((n,row)=>n+(row as HTMLElement).offsetHeight*(parseFloat(getComputedStyle(table).zoom)||1),0))):dom.offsetHeight;const maxY=Math.max(0,g.height-caption-(natural+caption+8>g.height?32:natural+8));return {caption,natural,maxY,hasTables:tables.length>0};}
/** Coordinates are page-local; the text margin is not a placement restriction. */
function placeBody(dom:HTMLElement,value:unknown,root:HTMLElement,enabled:boolean,widthPercent?:number){
 const original=freePosition(value),p=pagePosition(value,root);const reset=()=>{if(dom.dataset.noteMargins){const saved=JSON.parse(dom.dataset.noteMargins) as string[];dom.style.removeProperty('margin');['top','right','bottom','left'].forEach((side,i)=>{if(saved[i])dom.style.setProperty('margin-'+side,saved[i]);});delete dom.dataset.noteMargins;}for(const key of ['left','top','position','height','column-width','column-gap','column-fill'])dom.style.removeProperty(key);if(dom.dataset.noteWidth)dom.style.width=(widthPercent??dom.dataset.noteWidth)+'%';delete dom.dataset.noteWidth;};
 if(!p){delete dom.dataset.notePosition;reset();return;}dom.dataset.notePosition=String(value);if(!enabled){reset();return;}
 const g=paperMetrics(root),percent=widthPercent??Number(dom.dataset.noteWidth??(dom.style.width.endsWith('%')?parseFloat(dom.style.width):100));if(!dom.dataset.noteMargins)dom.dataset.noteMargins=JSON.stringify([dom.style.marginTop,dom.style.marginRight,dom.style.marginBottom,dom.style.marginLeft]);dom.style.margin='0';dom.dataset.noteWidth=String(percent);dom.style.width=(original?.version===1?g.innerWidth:g.width)*percent/100+'px';
 const offset=registerPageOffset(root,p.page);
 if(dom.dataset.notePageInk==='true'){
  Object.assign(dom.style,{position:'absolute',left:(offset.x-g.margin)+'px',top:(offset.y-g.margin)+'px',width:g.width+'px',height:g.height+'px'});
  return;
 }
 dom.style.position='absolute';dom.style.left=(offset.x+clamp(p.x,0,g.width-dom.offsetWidth)-g.margin)+'px';const {caption,natural,maxY,hasTables}=formatPlacementHeight(dom,root);const y=hasTables?snapFormatY(root,p.y,maxY):clamp(p.y,0,maxY);dom.style.top=(offset.y+y+caption-g.margin)+'px';
 // Long free workings continue in page columns rather than silently becoming inline.
 if(dom.matches('.tableWrapper,.note-account')){const available=Math.max(32,g.height-y-caption-8);if(natural>available+2&&!root.closest('[data-stacked-register=true]')){dom.style.height=available+'px';dom.style.columnWidth=dom.offsetWidth+'px';dom.style.columnGap=Math.max(0,g.stride-dom.offsetWidth)+'px';dom.style.columnFill='auto';}else{for(const key of ['height','column-width','column-gap','column-fill'])dom.style.removeProperty(key);}}
}
/** Linked financial headings travel with their working without reparenting editable DOM. */
export function applyObjectPosition(dom:HTMLElement,value:unknown,root:HTMLElement,enabled:boolean,widthPercent?:number,textScale=Number(dom.dataset.noteObjectScale)||1){
 dom.dataset.noteObjectScale=String(textScale);const owner=dom.id||dom.querySelector('table')?.id,captions=owner?Array.from(root.querySelectorAll<HTMLElement>('[data-ca-owner]')).filter(el=>el.dataset.caOwner===owner):[],p=freePosition(value);
 if(!p||!enabled){for(const el of captions){if(el.dataset.noteCompanionStyle!==undefined){el.style.cssText=el.dataset.noteCompanionStyle;delete el.dataset.noteCompanionStyle;delete el.dataset.noteCompanion;}if(widthPercent){if(!el.dataset.noteBaseFont)el.dataset.noteBaseFont=String(parseFloat(getComputedStyle(el).fontSize)/(Number(el.dataset.noteScale)||1));el.style.fontSize=(Number(el.dataset.noteBaseFont)*textScale)+'px';el.style.maxWidth=widthPercent+'%';}}delete dom.dataset.noteCaptionHeight;placeBody(dom,value,root,enabled,widthPercent);return;}
 placeBody(dom,value,root,enabled,widthPercent);const captionGap=notebookPitch(root)&&dom.matches('table,.tableWrapper,.note-account')?0:8;let height=0;for(const el of captions){if(el.dataset.noteCompanionStyle===undefined)el.dataset.noteCompanionStyle=el.style.cssText;el.dataset.noteCompanion=owner;if(!el.dataset.noteBaseFont)el.dataset.noteBaseFont=String(parseFloat(getComputedStyle(el).fontSize)/(Number(el.dataset.noteScale)||1));el.style.fontSize=(Number(el.dataset.noteBaseFont)*textScale)+'px';el.style.maxWidth='none';Object.assign(el.style,{position:'absolute',width:dom.style.width,left:dom.style.left,margin:'0',top:'0'});height+=el.offsetHeight+captionGap;}
 dom.dataset.noteCaptionHeight=String(height);placeBody(dom,value,root,enabled,widthPercent);let top=parseFloat(dom.style.top)-height;for(const el of captions){el.style.top=top+'px';top+=el.offsetHeight+captionGap;}
}
export function positionPrintedObjects(root:HTMLElement){for(const el of root.querySelectorAll<HTMLElement>('[data-note-position]')){if(el.tagName==='TABLE'){const wrapper=el.ownerDocument.createElement('div');wrapper.className='tableWrapper';wrapper.dataset.notePosition=el.dataset.notePosition;wrapper.dataset.noteObjectScale=el.dataset.noteObjectScale??'1';wrapper.style.width=el.style.width||'100%';delete el.dataset.notePosition;el.style.width='100%';el.before(wrapper);wrapper.append(el);applyObjectPosition(wrapper,wrapper.dataset.notePosition,root,true);}else applyObjectPosition(el,el.dataset.notePosition,root,true);}for(const table of root.querySelectorAll<HTMLElement>('.note-account,table'))if(!table.closest('[data-note-position]')){const width=parseFloat(table.style.width)||100;applyObjectPosition(table,null,root,true,width);}for(const table of root.querySelectorAll<HTMLElement>('table'))fitNumericCells(table);}

export function fitNumericCells(table:HTMLElement){for(const cell of table.querySelectorAll<HTMLElement>('td[data-ca-kind=amount],td[data-ca-kind=number],td[data-ca-kind=percent]')){if(!cell.dataset.noteNumberFont)cell.dataset.noteNumberFont=getComputedStyle(cell).fontSize;cell.style.fontSize=cell.dataset.noteNumberFont;const paragraph=cell.querySelector('p');if(!paragraph||!paragraph.textContent)continue;const range=document.createRange();range.selectNodeContents(paragraph);const actual=range.getBoundingClientRect().width,available=paragraph.getBoundingClientRect().width,base=parseFloat(cell.dataset.noteNumberFont);if(actual>available&&available>0)cell.style.fontSize=Math.max(8,base*available/actual)+'px';cell.title=paragraph.textContent;}}

/** Absolute multicolumn children do not reliably contribute to parent scrollWidth. */
export function positionedPageCount(root:HTMLElement,firstWidth:number,stride:number){const rect=root.getBoundingClientRect(),scale=rect.width/root.offsetWidth||1;let right=root.scrollWidth;for(const object of root.querySelectorAll<HTMLElement>('[data-note-position]')){for(const el of [object,...Array.from(object.querySelectorAll<HTMLElement>('tr'))])for(const box of el.getClientRects())right=Math.max(right,(box.right-rect.left)/scale);}return Math.min(5000,pageCountFromWidth(right,firstWidth,stride));}

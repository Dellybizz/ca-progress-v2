// Adapt SheetJS data to native Jspreadsheet worksheet options. No executable
// formulas, HTML, external links, macros or arbitrary imported CSS.
// SheetJS retains raw OOXML parts; presentation metadata supplements its values.
const MAX_ROWS=2000, MAX_COLUMNS=120, MAX_CELLS=120000, MAX_SHEETS=30;
const escapeName=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bounded=(value,min,max)=>Math.max(min,Math.min(max,value));
const hex=value=>typeof value==='string'&&/^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)?'#'+value.slice(-6):'';
const children=(node,name)=>Array.from(node?.children||[]).filter(child=>child.localName===name);
const child=(node,name)=>children(node,name)[0];
const attr=(node,name)=>node?.getAttribute(name)||'';
function xmlPart(book,path){
 const bytes=book.files?.[path]?.content;
 if(!bytes||typeof DOMParser==='undefined'||bytes.length>8*1024*1024)return null;
 const xml=typeof bytes==='string'?bytes:new TextDecoder().decode(bytes instanceof Uint8Array?bytes:Uint8Array.from(bytes));
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))return null;
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 return doc.getElementsByTagName('parsererror').length?null:doc.documentElement;
}
function presentation(book){
 const styles=xmlPart(book,'xl/styles.xml'),workbook=xmlPart(book,'xl/workbook.xml'),rels=xmlPart(book,'xl/_rels/workbook.xml.rels');
 const fonts=children(child(styles,'fonts'),'font'),fills=children(child(styles,'fills'),'fill'),borders=children(child(styles,'borders'),'border');
 const theme=xmlPart(book,'xl/theme/theme1.xml');
 const scheme=Array.from(theme?.getElementsByTagNameNS('*','clrScheme')||[])[0];
 const themeNames=['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'];
 function color(node){
  let result=hex(attr(node,'rgb'));const t=attr(node,'theme');const index=attr(node,'indexed');const indexed=['#000000','#FFFFFF','#FF0000','#00FF00','#0000FF','#FFFF00','#FF00FF','#00FFFF','#000000','#FFFFFF','#FF0000','#00FF00','#0000FF','#FFFF00','#FF00FF','#00FFFF','#800000','#008000','#000080','#808000','#800080','#008080','#C0C0C0','#808080'];if(!result&&/^\d+$/.test(index))result=indexed[Number(index)]||'';
  if(!result&&/^\d+$/.test(t)){const c=child(scheme,themeNames[Number(t)])?.children?.[0];result=hex(attr(c,'lastClr')||attr(c,'val'));}
  const tint=Number(attr(node,'tint'));if(result&&Number.isFinite(tint)&&tint!==0&&Math.abs(tint)<=1){result='#'+[1,3,5].map(i=>{const n=parseInt(result.slice(i,i+2),16);return Math.round(tint<0?n*(1+tint):n+(255-n)*tint).toString(16).padStart(2,'0');}).join('');}
  return result;
 }
 const css=children(child(styles,'cellXfs'),'xf').map(xf=>{
  const rules=[];const add=(key,value)=>{if(value)rules.push(key+':'+value);};
  const font=fonts[Number(attr(xf,'fontId'))],fill=child(fills[Number(attr(xf,'fillId'))],'patternFill'),border=borders[Number(attr(xf,'borderId'))],align=child(xf,'alignment');
  const flag=name=>{const n=child(font,name);return n&&!['0','false'].includes(attr(n,'val'));};
  if(flag('b'))add('font-weight','bold');if(flag('i'))add('font-style','italic');
  const decoration=[flag('u')?'underline':'',flag('strike')?'line-through':''].filter(Boolean).join(' ');add('text-decoration',decoration);
  const size=Number(attr(child(font,'sz'),'val'));if(size>0)add('font-size',bounded(size,6,48)+'pt');
  const family=attr(child(font,'name'),'val');if(/^[a-z0-9 -]{1,40}$/i.test(family))add('font-family','"'+family+'",sans-serif');
  add('color',color(child(font,'color')));
  if(attr(fill,'patternType')==='solid')add('background-color',color(child(fill,'fgColor')));
  else if(['lightGrid','darkGrid','lightTrellis','darkTrellis','lightHorizontal','lightVertical','lightDown','lightUp'].includes(attr(fill,'patternType'))){const fg=color(child(fill,'fgColor'))||'#94a3b8',bg=color(child(fill,'bgColor'))||'#ffffff';add('background-color',bg);const stripe=a=>'repeating-linear-gradient('+a+'deg,transparent 0px,transparent 5px,'+fg+' 5px,'+fg+' 6px)';const kind=attr(fill,'patternType');add('background-image',kind.endsWith('Grid')?stripe(0)+','+stripe(90):kind.endsWith('Trellis')?stripe(45)+','+stripe(135):stripe(kind.endsWith('Horizontal')?0:kind.endsWith('Vertical')?90:kind.endsWith('Up')?45:135));}
  const gradient=child(fills[Number(attr(xf,'fillId'))],'gradientFill');if(gradient){const stops=children(gradient,'stop').slice(0,12).map(st=>{const p=Number(attr(st,'position')),c=color(st.children?.[0]);return c&&Number.isFinite(p)?c+' '+bounded(p,0,1)*100+'%':'';}).filter(Boolean);if(stops.length>1)add('background-image','linear-gradient('+bounded(Number(attr(gradient,'degree'))||0,0,360)+'deg,'+stops.join(',')+')');}
  const diag=child(border,'diagonal');if(diag&&(attr(border,'diagonalUp')==='1'||attr(border,'diagonalDown')==='1')){const ink=color(child(diag,'color'))||'#777777';add('background-image','linear-gradient(to '+(attr(border,'diagonalUp')==='1'?'top':'bottom')+' right,transparent 49.5%,'+ink+' 50%,transparent 50.5%)');}
  for(const side of ['top','right','bottom','left']){const line=child(border,side),kind=attr(line,'style');const lineType=({thin:'1px solid',hair:'1px solid',medium:'2px solid',thick:'3px solid',double:'3px double',dashed:'1px dashed',dotted:'1px dotted',mediumDashed:'2px dashed',dashDot:'1px dashed',dashDotDot:'1px dashed',mediumDashDot:'2px dashed',mediumDashDotDot:'2px dashed',slantDashDot:'2px dashed'})[kind];if(typeof lineType==='string')add('border-'+side,lineType+' '+(color(child(line,'color'))||'#777777'));}
  const h=attr(align,'horizontal'),v=attr(align,'vertical');if(['left','center','right','justify'].includes(h))add('text-align',h);if(['top','center','bottom'].includes(v))add('vertical-align',v==='center'?'middle':v);
  if(['1','true'].includes(attr(align,'wrapText')))add('white-space','pre-wrap');const indent=Number(attr(align,'indent'));if(Number.isFinite(indent)&&indent>0)add(h==='right'?'padding-right':'padding-left',bounded(indent,0,15)*8+'px');
  return rules.join(';');
 });
 const dxfs=children(child(styles,'dxfs'),'dxf').map(dxf=>{
  const font=child(dxf,'font'),fill=child(child(dxf,'fill'),'patternFill'),rules=[];
  const add=(key,value)=>{if(value)rules.push(key+':'+value);};
  if(child(font,'b')&&!['0','false'].includes(attr(child(font,'b'),'val')))add('font-weight','bold');
  if(child(font,'i')&&!['0','false'].includes(attr(child(font,'i'),'val')))add('font-style','italic');
  add('color',color(child(font,'color')));add('background-color',color(child(fill,'fgColor'))||color(child(fill,'bgColor')));
  return rules.join(';');
 });
 const targets=new Map(children(rels,'Relationship').filter(r=>attr(r,'TargetMode')!=='External'&&/\/worksheet$/.test(attr(r,'Type'))).map(r=>[attr(r,'Id'),attr(r,'Target')]));
 const sheets=new Map(children(child(workbook,'sheets'),'sheet').map(sheet=>[attr(sheet,'name'),targets.get(attr(sheet,'r:id')||sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id'))]));
 return name=>{
  const target=sheets.get(name)||'',path=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(!/^xl\/worksheets\/[a-z0-9_.-]+\.xml$/i.test(path))return {};
  const root=xmlPart(book,path);if(!root)return {};
  const cellStyles={},rowHeights={},rowMeta={},colMeta={};
  for(const col of children(child(root,'cols'),'col')){const first=Number(attr(col,'min'))-1,last=Math.min(MAX_COLUMNS-1,Number(attr(col,'max'))-1);if(first>=0)for(let c=first;c<=last;c++)colMeta[c]={hidden:['1','true'].includes(attr(col,'hidden')),level:bounded(Number(attr(col,'outlineLevel'))||0,0,7)};}
  for(const row of children(child(root,'sheetData'),'row')){
   const r=Number(attr(row,'r'))-1,h=Number(attr(row,'ht'));if(r>=0&&r<MAX_ROWS&&h>0)rowHeights[r]=bounded(Math.round(h*4/3),12,400);
   if(r<0||r>=MAX_ROWS)continue;rowMeta[r]={hidden:['1','true'].includes(attr(row,'hidden')),level:bounded(Number(attr(row,'outlineLevel'))||0,0,7)};
   for(const cell of children(row,'c')){const address=attr(cell,'r'),style=attr(cell,'s')?css[Number(attr(cell,'s'))]:'';if(style&&/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(address))cellStyles[address]=style;}
  }
  const view=child(child(root,'sheetViews'),'sheetView'),pane=child(view,'pane');
  const frozen=attr(pane,'state').startsWith('frozen');
  const conditional=[];for(const region of children(root,'conditionalFormatting').slice(0,200))for(const rule of children(region,'cfRule').slice(0,100)){
   if(conditional.length>=500)break;const scale=child(rule,'colorScale')||child(rule,'dataBar')||child(rule,'iconSet');conditional.push({ranges:attr(region,'sqref').trim().split(/\s+/).slice(0,100),type:attr(rule,'type'),operator:attr(rule,'operator'),priority:Number(attr(rule,'priority'))||999,stop:['1','true'].includes(attr(rule,'stopIfTrue')),text:attr(rule,'text'),aboveAverage:attr(rule,'aboveAverage')!=='0',bottom:attr(rule,'bottom')==='1',rank:Number(attr(rule,'rank'))||10,percent:attr(rule,'percent')==='1',formulas:children(rule,'formula').map(f=>f.textContent),style:attr(rule,'dxfId')?dxfs[Number(attr(rule,'dxfId'))]||'':'',colors:children(scale,'color').map(color),iconSet:attr(scale,'iconSet'),reverse:['1','true'].includes(attr(scale,'reverse')),thresholds:children(scale,'cfvo').map(vo=>({type:attr(vo,'type'),val:attr(vo,'val'),gte:attr(vo,'gte')!=='0'}))});
  }
  const objects=globalThis.caSheetObjects?.getObjects(book,path,root,xmlPart)||[];
  const setup=child(root,'pageSetup'),margins=child(root,'pageMargins');const printMargins=Object.fromEntries(['left','right','top','bottom'].map(k=>[k,attr(margins,k)===''?10:bounded(Number(attr(margins,k))*25.4||0,0,50)]));
  const breaks=k=>children(child(root,k),'brk').filter(b=>['1','true'].includes(attr(b,'man'))).map(b=>Number(attr(b,'id'))).filter(n=>Number.isInteger(n)&&n>0&&n<MAX_ROWS);
  const useFit=['1','true'].includes(attr(child(child(root,'sheetPr'),'pageSetUpPr'),'fitToPage'));
  const printSetup={gridLines:['1','true'].includes(attr(child(root,'printOptions'),'gridLines')),paper:Number(attr(setup,'paperSize'))||9,scale:bounded(Number(attr(setup,'scale'))||100,10,400),fitWidth:useFit?(attr(setup,'fitToWidth')===''?1:Math.max(0,Number(attr(setup,'fitToWidth'))||0)):0,fitHeight:useFit?(attr(setup,'fitToHeight')===''?1:Math.max(0,Number(attr(setup,'fitToHeight'))||0)):0,rowBreaks:breaks('rowBreaks'),colBreaks:breaks('colBreaks'),order:attr(setup,'pageOrder')};
  return {...globalThis.caSheetMetadata?.read(book,path,root,xmlPart,name),conditional,objects,cellStyles,rowHeights,rowMeta,colMeta,printMargins,printSetup,showGridLines:!['0','false'].includes(attr(view,'showGridLines')),orientation:attr(setup,'orientation'),freezeColumns:frozen?Math.floor(Number(attr(pane,'xSplit')))||0:0,freezeRows:frozen?Math.floor(Number(attr(pane,'ySplit')))||0:0};
 };
}
function parseWorkbook(XLSX,buffer,format){
 const csv=format==='csv';
 const input=csv?new TextDecoder('utf-8',{fatal:true}).decode(buffer):buffer;
 return XLSX.read(input,{raw:csv,...(csv?{FS:','}:{}),type:csv?'string':'array',sheetRows:MAX_ROWS+1,cellDates:false,cellHTML:false,cellFormula:true,cellStyles:true,cellNF:true,bookVBA:false,bookFiles:true});
}
function workbookOptions(XLSX,buffer,format,parsed){
 const book=parsed||parseWorkbook(XLSX,buffer,format);
 const visible=book.SheetNames.filter((_,i)=>!book.Workbook?.Sheets?.[i]?.Hidden);
 if(!visible.length)throw Error('This workbook has no visible worksheets.');
 if(visible.length>MAX_SHEETS)throw Error('This workbook has too many worksheets for preview.');
 let cells=0,limited=false,sparkBudget=600;
 let baseRemaining=visible.reduce((sum,name)=>{const e=XLSX.utils.decode_range(book.Sheets[name]['!fullref']||book.Sheets[name]['!ref']||'A1').e;return sum+Math.min(MAX_ROWS,e.r+1)*Math.min(MAX_COLUMNS,e.c+1);},0);
 const getPresentation=presentation(book),details=[];
 const worksheets=visible.map(name=>{
  const sheet=book.Sheets[name],range=XLSX.utils.decode_range(sheet['!fullref']||sheet['!ref']||'A1');
  const meta=getPresentation(name);let rows=Math.min(MAX_ROWS,range.e.r+1),cols=Math.min(MAX_COLUMNS,range.e.c+1);
  baseRemaining-=rows*cols;const bounds=globalThis.caSheetObjects?.drawingBounds(meta.objects||[],rows,cols);if(bounds){if(cells+bounds.rows*bounds.cols+baseRemaining<=MAX_CELLS){rows=bounds.rows;cols=bounds.cols;}else limited=true;if(bounds.limited)limited=true;}
  const sparks=Object.keys(meta.sparklines||{});if(sparks.length>sparkBudget){for(const key of sparks.slice(sparkBudget))delete meta.sparklines[key];limited=true;}sparkBudget-=Math.min(sparkBudget,sparks.length);
  const extra=globalThis.caSheetMetadata?.extents(meta.tables||[],meta.sparklines||{},rows,cols);if(extra){if(cells+extra.rows*extra.cols+baseRemaining<=MAX_CELLS){rows=extra.rows;cols=extra.cols;}else limited=true;if(extra.limited)limited=true;}
  if(rows<1||cols<1||!Number.isSafeInteger(rows)||!Number.isSafeInteger(cols))throw Error('Invalid worksheet dimensions.');
  if(range.e.r>=MAX_ROWS||range.e.c>=MAX_COLUMNS)limited=true;
  cells+=rows*cols;
  if(cells>MAX_CELLS)throw Error('This workbook exceeds the spreadsheet preview cell budget.');
  const style={},formulas={},rowOptions={},raw=[],notes={},links={};let icons={};
  const data=Array.from({length:rows},(_,r)=>{raw[r]=[];return Array.from({length:cols},(_,c)=>{
   const address=XLSX.utils.encode_cell({r,c}),cell=sheet[address];
   raw[r][c]=typeof cell?.v==='number'&&Number.isFinite(cell.v)?cell.v:String(cell?.v??'').slice(0,4096);
   const css=meta.cellStyles?.[address]||'',fill=cell?.s?.patternType==='solid'?hex(cell.s.fgColor?.rgb):'';
   const numeric=cell?.t==='n'?'text-align:right':'';
   const rules=[numeric,fill?'background-color:'+fill:'',css].filter(Boolean).join(';');if(rules)style[address]=rules;
   if(Array.isArray(cell?.c)&&cell.c.length)notes[address]=cell.c.slice(0,8).map(n=>({author:String(n.a||'').slice(0,100),text:String(n.t||'').slice(0,2000)}));
   if(typeof cell?.l?.Target==='string')links[address]={target:cell.l.Target.slice(0,2048),tooltip:String(cell.l.Tooltip||'').slice(0,200)};
   if(typeof cell?.f==='string')formulas[address]='='+cell.f.slice(0,4096);
   if(!cell)return '';let formatted=cell.w;if(cell.t==='e'&&formatted==null)formatted=({0:'#NULL!',7:'#DIV/0!',15:'#VALUE!',23:'#REF!',29:'#NAME?',36:'#NUM!',42:'#N/A',43:'#GETTING_DATA'})[cell.v]||String(cell.v);if(formatted==null&&cell.t==='n'&&typeof cell.z==='string'&&cell.z.length<=200&&XLSX.SSF){try{formatted=XLSX.SSF.format(cell.z,cell.v);}catch{/* Keep raw value when the format is unsupported. */}}return String(formatted??cell.v??'').slice(0,4096);
  });});
  globalThis.caSheetMetadata?.tableStyles(meta.tables||[],style,rows,cols);
  if(meta.conditional?.length&&globalThis.caSheetAdvanced){const result=globalThis.caSheetAdvanced.conditionalStyles(raw,meta.conditional);for(const [key,rule]of Object.entries(result.styles))style[key]=[style[key],rule].filter(Boolean).join(';');icons=result.icons||{};if(result.limited)limited=true;}
  const mergeCells={};
  for(const merge of sheet['!merges']||[]){
   if(merge.s.r>=0&&merge.s.c>=0&&merge.e.r<rows&&merge.e.c<cols&&merge.e.r>=merge.s.r&&merge.e.c>=merge.s.c){
    mergeCells[XLSX.utils.encode_cell(merge.s)]=[merge.e.c-merge.s.c+1,merge.e.r-merge.s.r+1];
   }
  }
  for(let r=0;r<rows;r++){const h=meta.rowHeights?.[r]||sheet['!rows']?.[r]?.hpx||(sheet['!rows']?.[r]?.hpt||0)*4/3;if(h>0)rowOptions[r]={height:bounded(Math.round(h),12,400)};}
  const freezeRows=bounded(meta.freezeRows||0,0,rows-1),canFreeze=freezeRows>0&&freezeRows<=20&&rows*cols<=24000;
  if(freezeRows&&!canFreeze)limited=true;
  const rowMeta=Array.from({length:rows},(_,r)=>meta.rowMeta?.[r]||{hidden:!!sheet['!rows']?.[r]?.hidden,level:sheet['!rows']?.[r]?.level||0}),colMeta=Array.from({length:cols},(_,c)=>meta.colMeta?.[c]||{hidden:!!sheet['!cols']?.[c]?.hidden,level:sheet['!cols']?.[c]?.level||0});
  details.push({formulas,raw,tables:meta.tables||[],validations:meta.validations||[],sparklines:meta.sparklines||{},objects:meta.objects||[],name,freezeRows,canFreeze,notes,links,icons,rowMeta,colMeta,orientation:meta.orientation||'portrait',printMargins:meta.printMargins,printSetup:meta.printSetup,showGridLines:meta.showGridLines!==false});
  const columns=Array.from({length:cols},(_,c)=>({type:'text',width:Math.max(50,Math.min(480,Number(sheet['!cols']?.[c]?.wpx)||Math.round((Number(sheet['!cols']?.[c]?.wch)||16)*7))),align:'left'}));
  return {worksheetName:escapeName(name),data,columns,mergeCells,style,rows:rowOptions,freezeColumns:bounded(meta.freezeColumns||0,0,cols-1),editable:false,rowResize:false,columnResize:false,allowComments:false,allowInsertRow:false,allowInsertColumn:false,allowManualInsertRow:false,allowManualInsertColumn:false,allowDeleteRow:false,allowDeleteColumn:false,allowRenameColumn:false,columnDrag:false,rowDrag:false,columnSorting:false,selectionCopy:false,tableOverflow:true,tableWidth:'100%',tableHeight:'calc(var(--sheet-height, 100dvh) - 90px)',lazyLoading:!canFreeze&&!(meta.objects?.some(o=>o.geometry)&&rows*cols<=24000),search:false};
 });
 const names=(book.Workbook?.Names||[]).slice(0,300).flatMap(n=>{const scope=n.Sheet===undefined?0:visible.indexOf(book.SheetNames[n.Sheet]);if(scope<0)return [];const ref=String(n.Ref||'').slice(0,500),target=globalThis.caSheetFidelity?.target(ref,visible,scope);return target?[{name:String(n.Name||'').slice(0,100),ref,target}]:[];});
 return {worksheets,limited,details,names};
}

if(typeof window!=='undefined')window.caSpreadsheetWorkbookOptions=workbookOptions;

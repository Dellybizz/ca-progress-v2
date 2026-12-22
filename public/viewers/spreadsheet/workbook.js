// Adapt SheetJS data to native Jspreadsheet worksheet options. No executable
// formulas, HTML, external links, macros or arbitrary imported styles.
const MAX_ROWS=2000, MAX_COLUMNS=120, MAX_CELLS=120000, MAX_SHEETS=30;
const escapeName=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function workbookOptions(XLSX,buffer){
 const book=XLSX.read(buffer,{type:'array',sheetRows:MAX_ROWS+1,cellDates:false,cellHTML:false,cellFormula:false,cellStyles:true,bookVBA:false});
 const visible=book.SheetNames.filter((_,i)=>!book.Workbook?.Sheets?.[i]?.Hidden);
 if(!visible.length)throw Error('This workbook has no visible worksheets.');
 if(visible.length>MAX_SHEETS)throw Error('This workbook has too many worksheets for preview.');
 let cells=0,limited=false;
 const worksheets=visible.map(name=>{
  const sheet=book.Sheets[name],range=XLSX.utils.decode_range(sheet['!fullref']||sheet['!ref']||'A1');
  const rows=Math.min(MAX_ROWS,range.e.r+1),cols=Math.min(MAX_COLUMNS,range.e.c+1);
  if(rows<1||cols<1||!Number.isSafeInteger(rows)||!Number.isSafeInteger(cols))throw Error('Invalid worksheet dimensions.');
  if(range.e.r>=MAX_ROWS||range.e.c>=MAX_COLUMNS)limited=true;
  cells+=rows*cols;
  if(cells>MAX_CELLS)throw Error('This workbook exceeds the spreadsheet preview cell budget.');
  const data=Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>{
   const cell=sheet[XLSX.utils.encode_cell({r,c})];
   return cell?String(cell.w??cell.v??'').slice(0,4096):'';
  }));
  const mergeCells={};
  for(const merge of sheet['!merges']||[]){
   if(merge.s.r>=0&&merge.s.c>=0&&merge.e.r<rows&&merge.e.c<cols&&merge.e.r>=merge.s.r&&merge.e.c>=merge.s.c){
    mergeCells[XLSX.utils.encode_cell(merge.s)]=[merge.e.c-merge.s.c+1,merge.e.r-merge.s.r+1];
   }
  }
  const columns=Array.from({length:cols},(_,c)=>({type:'text',width:Math.max(50,Math.min(480,Number(sheet['!cols']?.[c]?.wpx)||Math.round((Number(sheet['!cols']?.[c]?.wch)||16)*7))),align:'left'}));
  return {worksheetName:escapeName(name),data,columns,mergeCells,editable:false,allowComments:false,allowInsertRow:false,allowInsertColumn:false,allowManualInsertRow:false,allowManualInsertColumn:false,allowDeleteRow:false,allowDeleteColumn:false,allowRenameColumn:false,columnDrag:false,rowDrag:false,columnSorting:false,selectionCopy:false,tableOverflow:true,tableWidth:'100%',tableHeight:'calc(100dvh - 54px)',lazyLoading:true};
 });
 return {worksheets,limited};
}

if(typeof window!=='undefined')window.caSpreadsheetWorkbookOptions=workbookOptions;

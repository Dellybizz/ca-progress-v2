import type {FinancialColumn} from './financial-formats';
export function pairedFormat(id:string,variant:string){return ['Horizontal','T-account'].includes(variant)||['branch','partnership','revaluation','cashbook','npo'].includes(id)||id==='investment'&&variant!=='Investment register';}
export function catalogueRows(id:string,variant:string):string[]|null{
 if(id==='working-note'&&variant==='Supporting schedule')return ['Opening amount','Additions','Deductions','Closing amount'];
 if(id==='revaluation'&&variant==='Memorandum revaluation')return ['Part I — revaluation | Part I — revaluation','Decrease in assets | Increase in assets','Increase in liabilities | Decrease in liabilities','Profit / loss transferred | Profit / loss transferred','Part I total | Part I total','Part II — reversal | Part II — reversal','Reversal of increases | Reversal of decreases','Old ratio transfer | New ratio transfer','Part II total | Part II total'];
 if(id==='bank')return variant==='Adjusted cash book'?['Balance as per cash book','Interest / direct credits not recorded','Other direct receipts','Bank charges not recorded','Direct debits / payments not recorded','Cash-book errors / corrections','Adjusted cash-book balance']:variant==='Pass-book starting balance'?['Balance as per pass book','Cheques issued but not presented','Cheques deposited but not credited','Bank charges not in cash book','Interest / direct credits not in cash book','Direct debits not in cash book','Errors / corrections','Balance as per cash book']:['Balance as per cash book','Cheques issued but not presented','Cheques deposited but not credited','Bank charges not in cash book','Interest / direct credits not in cash book','Direct debits not in cash book','Errors / corrections','Balance as per pass book'];
 if(id==='tax')return variant==='Reconciliation'?['Accounting profit','Permanent differences — additions','Permanent differences — deductions','Temporary differences — additions','Temporary differences — deductions','Taxable income','Current tax','Deferred tax expense / credit','Tax expense per accounts','Effective rate / explanation']:variant==='Company'?['Assessment year / tax option','Profit before tax','Book expenses not deductible','Income dealt with separately','Tax depreciation adjustment','Taxable business income','Income under other heads','Set-off of losses','Gross total income','Eligible deductions','Total income','Tax at applicable rate','Surcharge / cess','MAT / credits, if applicable','TDS / advance tax','Net tax payable / refund']:['Assessment year / tax regime','Income from salary','Income from house property','Business / professional income','Capital gains','Income from other sources','Set-off of losses','Gross total income','Eligible deductions','Total income','Tax on slabs / special rates','Rebate / surcharge / cess','TDS / advance tax','Net tax payable / refund'];
 if(id==='partnership'&&variant==='Current account')return ['Drawings | Opening current balance','Interest on drawings | Interest on capital','Share of loss | Salary / commission','Closing current balance | Share of profit'];
 if(id==='npo')return variant==='Receipts & payments'?['Opening cash / bank | Payments for activities','Subscriptions received | Administration payments','Donations received | Capital payments','Capital receipts | Other payments','Other receipts | Closing cash / bank']:['Activity expenses | Subscriptions earned','Administration expenses | Revenue donations','Other revenue expenses | Other revenue income','Surplus transferred / deficit | '];
 if(id==='cashbook')return ['Balance b/d | ',' | ',' | ',' | Balance c/d'];
 if(id==='consolidation')return variant==='Non-controlling interest'?['Net assets at acquisition','NCI share at acquisition','Post-acquisition profit','Other equity movements','NCI share of movements','Closing NCI']:variant==='Group reserves'?['Parent reserves','Subsidiary post-acquisition reserves','Group share','Consolidation adjustments','Group reserves']:variant==='Pre / post acquisition'?['Acquisition date','Opening reserves','Profit to acquisition','Pre-acquisition reserves','Closing reserves','Post-acquisition reserves']:['Consideration transferred','NCI at acquisition','Previously held interest','Net identifiable assets','Goodwill / capital reserve'];
 if(id==='department')return variant==='Trading'?['Sales','Opening inventory','Purchases','Direct expenses','Closing inventory','Gross profit']:variant==='Profit & loss'?['Gross profit','Other income','Allocated expenses','Direct department expenses','Net profit']:['Sales','Opening inventory','Purchases','Direct expenses','Closing inventory','Gross profit','Other income','Allocated expenses','Net profit'];
 if(id==='investment'&&variant!=='Investment register')return ['Opening holding | Sale','Purchase | Interest / dividend',variant==='Cum-interest'?'Interest included in consideration | Interest included in sale consideration':'Interest paid separately | Interest received separately','Interest / dividend | Closing holding'];
 return null;
}
export function catalogueColumns(id:string,variant:string,currency:string,periods:string[]):FinancialColumn[]|null{
 const text=(id:string,label:string,role:FinancialColumn['role']='text'):FinancialColumn=>({id,label,kind:'text',role});
 const num=(id:string,label:string,kind:FinancialColumn['kind']='amount'):FinancialColumn=>({id,label:label+(kind==='amount'&&currency?' ('+currency+')':''),kind,role:kind==='amount'?'amount':kind==='percent'?'percent':'number'});
 const side=(prefix:string,fields:FinancialColumn[])=>fields.map(c=>({...c,id:prefix+'-'+c.id}));
 const descriptions=[text('label','Particulars','particulars')];
 if(id==='cashbook'){const kinds=variant==='Triple column'?['Discount','Cash','Bank']:variant==='Double column'?['Cash','Bank']:['Cash'];return ['left','right'].flatMap(p=>side(p,[text('date','Date','date'),...descriptions,...kinds.map(k=>num(k.toLowerCase(),k))]));}
 if(id==='partnership')return ['left','right'].flatMap(p=>side(p,[...descriptions,num('partner-a','Partner A'),num('partner-b','Partner B')]));
 if(id==='investment')return variant==='Investment register'?[text('date','Date','date'),text('particulars','Investment / transaction','particulars'),num('units','Units','number'),num('rate','Rate','number'),num('capital','Capital'),num('income','Income'),text('notes','Interest basis / working','text')]:['left','right'].flatMap(p=>side(p,[text('date','Date','date'),...descriptions,num('nominal','Nominal value'),num('income','Income'),num('capital','Capital')]));
 if(id==='npo')return ['left','right'].flatMap(p=>side(p,[...descriptions,num('amount',p==='left'?(variant==='Receipts & payments'?'Receipts':'Expenditure'):(variant==='Receipts & payments'?'Payments':'Income'))]));
 if(id==='department')return [text('particulars','Particulars','particulars'),num('department-a','Department A'),num('department-b','Department B'),num('total','Total'),text('allocation','Allocation basis')];
 if(id==='petty')return [text('date','Date','date'),text('voucher','Voucher','reference'),text('particulars','Particulars','particulars'),num('receipts','Receipts'),num('payments','Payments'),...(variant==='Analytical'?['Postage','Travel','Other'].map(n=>num(n.toLowerCase(),n)):[])];
 if(id==='working-note')return [text('particulars',variant==='Calculation'?'Calculation / explanation':'Particulars','particulars'),text('reference','Reference','reference'),num('period-0','Amount')];
 if(id==='depreciation')return [text('particulars','Asset','particulars'),...(variant==='Asset register'?[text('date','Acquired on','date'),text('method','Method')]:[]),num('opening','Opening value'),num('additions','Additions'),num('disposals','Disposals'),num('rate','Rate (%)','percent'),num('depreciation',variant==='Straight-line'?'SLM depreciation':variant==='Written-down value'?'WDV depreciation':'Depreciation'),num('closing','Closing value')];
 if(id==='ratio')return [text('particulars','Ratio','particulars'),text('numerator','Numerator / formula'),text('denominator','Denominator / formula'),...(variant==='Comparison'?(periods.length?periods:['Current','Previous']).map((p,i)=>num('result-'+i,p,'number')):[num('result','Result','number')]),text('comment','Interpretation')];
 if(id==='variance')return [text('particulars','Variance / working','particulars'),num('standard','Standard','number'),num('actual','Actual','number'),num('variance','Variance'),text('favourable','F / A','reference'),text('formula','Formula / explanation')];
 if(id==='budget')return [text('particulars',variant==='Production budget'?'Units / inventory working':'Particulars','particulars'),...(periods.length?periods:['Period 1','Period 2']).map((p,i)=>num('period-'+i,p,variant==='Production budget'?'number':'amount')),...(variant==='Flexible budget'?[text('behavior','Cost behavior'),num('activity','Activity / units','number')]:[])];
 if(id==='consolidation')return [text('particulars','Working / adjustment','particulars'),...(variant==='Pre / post acquisition'?[num('pre','Pre-acquisition'),num('post','Post-acquisition')]:[num('analysis','Analysis'),num('period-0','Final amount')]),num('ownership','Ownership (%)','percent'),text('reference','W.N. / explanation')];
 if(id==='bank')return [text('particulars','Particulars / explanation','particulars'),num('analysis','Analysis'),num('period-0','Final amount'),text('reference','W.N. / reference','reference')];
 if(id==='tax')return [text('particulars','Particulars / adjustment','particulars'),num('analysis','Analysis'),...(periods.length?periods:['Assessment year']).map((p,i)=>num('period-'+i,p)),text('reference','Provision / working')];
 if(id==='cashflow')return [text('particulars','Cash flow / adjustment','particulars'),num('analysis','Analysis'),...(periods.length?periods:['Current year']).map((p,i)=>num('period-'+i,p)),text('reference','W.N.','reference')];
 return null;
}


export const GROUPED_BALANCE_SECTIONS=[
 {id:'non-current-assets',label:'Non-current assets',side:'assets',items:['Property, plant and equipment','Intangible assets','Non-current investments']},
 {id:'current-assets',label:'Current assets',side:'assets',items:['Inventory','Trade receivables','Cash and cash equivalents']},
 {id:'equity',label:'Equity',side:'funding',items:['Share capital / capital','Reserves and surplus']},
 {id:'non-current-liabilities',label:'Non-current liabilities',side:'funding',items:['Long-term borrowings','Non-current provisions']},
 {id:'current-liabilities',label:'Current liabilities',side:'funding',items:['Trade payables','Short-term borrowings','Other current liabilities']}
] as const;

export const groupedBalanceRows=()=>[
 'Assets',
 ...GROUPED_BALANCE_SECTIONS.filter(section=>section.side==='assets').flatMap(section=>[section.label,...section.items,'Total '+section.label.toLowerCase()]),
 'Total assets',
 'Equity and liabilities',
 ...GROUPED_BALANCE_SECTIONS.filter(section=>section.side==='funding').flatMap(section=>[section.label,...section.items,'Total '+section.label.toLowerCase()]),
 'Total equity and liabilities',
 'Balance check (assets less equity and liabilities)'
];

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import Link from 'next/link';
import {getAcademicWeightage,type WeightageFilters} from '@/lib/resources/academic-weightage';
import {libraryHref} from './academic-catalogue';
import styles from './weightage.module.css';

type Model=Awaited<ReturnType<typeof getAcademicWeightage>>;
const marks=(half:number|null)=>half===null?'—':new Intl.NumberFormat('en-IN',{maximumFractionDigits:1}).format(half/2);
const percent=(number:number|null)=>number===null?'—':new Intl.NumberFormat('en-IN',{maximumFractionDigits:1}).format(number)+'%';
const numberOf=(value:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(value)?value:'';
const sourceLabels:Record<string,string>={PYQ:'Previous-year examinations',RTP:'Revision Test Papers',MTP:'Mock Test Papers'};

export function WeightageView({model,filters}:{model:Model;filters:WeightageFilters}){
 const {report,selected,scopes,attempts,targets}=model;
 const selectedTrend=filters.chapter&&report.rows.length?{
  name:filters.chapter,cells:report.papers.map((paper,index)=>{
   const cells=report.rows.map(row=>row.cells[index]).filter(cell=>cell.marks!==null);
   return {marks:cells.length?cells.reduce((sum,cell)=>sum+(cell.marks??0),0):null,complete:paper.complete};
  }),
 }:report.rows[0];
 const max=Math.max(1,...(selectedTrend?.cells.map(cell=>cell.marks??0)??[]));
 const href=(changes:Partial<WeightageFilters>)=>libraryHref({view:'weightage',...filters,scheme:selected?.scheme??'',subject:selected?.subject??'',...changes});
 return <main className={styles.page}>
  <header><nav aria-label="Resources"><Link href={libraryHref({level:filters.level,subject:selected?.subject??''})}>Academic Materials</Link><span aria-current="page">Academic Weightage</span></nav>
  <h1>{filters.chapter||'Chapter & Topic Weightage'}</h1>
  <p>{[selected?.subject,selected?.schemeLabel,sourceLabels[filters.source]].filter(Boolean).join(' · ')}</p></header>
  <form className={styles.filters}>
   <input type="hidden" name="view" value="weightage"/><input type="hidden" name="level" value={filters.level}/>
   <label>Scheme<select name="scheme" defaultValue={filters.scheme}><option value="">All registered schemes</option>
    {[...new Map(scopes.map(row=>[row.scheme,row.schemeLabel])).entries()].map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label>
   <label>Subject<select name="subject" defaultValue={selected?.subject??''}><option value="">First available subject</option>
    {[...new Set(scopes.map(row=>row.subject))].map(name=><option key={name}>{name}</option>)}</select></label>
   <label>Source<select name="source" defaultValue={filters.source}>{Object.entries(sourceLabels).map(([id,label])=><option value={id} key={id} title={label}>{id}</option>)}</select></label>
   <label>Range<select name="range" defaultValue={filters.range}><option value="3">Last 3 attempts</option><option value="6">Last 6 attempts</option>
    <option value="all">All available attempts</option></select></label>
   <label>Attempt<select name="attempt" defaultValue={filters.attempt}><option value="">Use selected range</option>
    {attempts.map(attempt=><option value={attempt.id} key={attempt.id}>{attempt.label}</option>)}</select></label>
   <label>From<input type="month" name="from" defaultValue={filters.from}/></label>
   <label>To<input type="month" name="to" defaultValue={filters.to}/></label>
   <label>Target attempt<select name="target" defaultValue={filters.target}><option value="">Historical view</option>
    {targets.map(attempt=><option value={attempt.id} key={attempt.id}>{attempt.label}</option>)}</select></label>
   <button>Apply filters</button>
  </form>
  {filters.chapter&&<Link href={href({chapter:''})}>All chapters</Link>}
  <section className={styles.panel}>
   <div className={styles.metrics}>
    {[['Expected papers',filters.source==='PYQ'&&report.expected?report.expected:'Unknown'],
     ['Available papers',report.available],['Fully analysed papers',report.complete],['Analysed marks',marks(report.total)]].map(([label,value])=>
     <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
   </div>
   <p className={styles.note}>Observed historical offered marks. Averages use fully analysed papers. Partial evidence does not establish a zero.</p>
   {!report.rows.length&&<p>No verified question marks are available in this selection.</p>}
  </section>
  {report.rows.length>0&&<>
   <section className={styles.panel}><h2>{filters.chapter?'Topic distribution':'Historical chapter distribution'}</h2>
    {report.rows.map(row=><details key={row.name} className={styles.distribution}>
     <summary><strong>{row.name}</strong><span>{row.average===null?'Average unavailable':marks(row.average)+' marks per complete paper'}</span>
      <progress max={100} value={row.share??0} aria-label={row.name+' share'}/>
      <small>{row.appearances} of {report.analysed} papers with verified evidence · {row.occurrences} mapped questions · {percent(row.share)} of analysed marks</small></summary>
     {!filters.chapter&&row.evidence.some(entry=>entry.chapter===row.name)&&<p><Link href={href({chapter:row.name})}>Explore topics →</Link></p>}
     <p>Observed low {marks(row.minimum)} · Observed high {marks(row.maximum)} · Total {marks(row.total)} marks</p>
     <ul>{row.evidence.map(entry=><li key={entry.id}>
      <strong>Question {entry.label}</strong>
      {' · '}{marks(entry.marks)} marks{entry.page!==null&&<> {entry.sourceUrl?'Source':'PDF'} page {entry.page}</>}
      {(()=>{const paper=report.papers.find(p=>p.rows.some(row=>row.id===entry.id));
        if(entry.sourceUrl)return <> <a href={entry.sourceUrl}>Original source</a></>;
        return paper?.href?<>{' · '}<Link href={paper.href+(paper.pageLinks===false?'':(paper.href.includes('?')?'&':'?')+'page='+entry.page)}>{paper.label}</Link></>:null;})()}
      {filters.target&&' · '+(entry.applicability?.replaceAll('_',' ')??'Applicability unavailable')}
     </li>)}</ul>
    </details>)}
   </section>
   <section className={styles.panel}><h2>Attempt-wise distribution</h2>
    <Table label="Attempt-wise distribution" layout="scroll" scrollClassName={styles.scroll} scrollLabel="Scrollable attempt matrix"><TableHeader><TableRow><TableHead scope="col">{filters.chapter?'Topic':'Chapter'}</TableHead>{report.papers.map(paper=>
     <TableHead key={paper.id} scope="col">{paper.label}{paper.series?' · S'+paper.series:''}</TableHead>)}</TableRow></TableHeader><TableBody>
     {report.rows.map(row=><TableRow key={row.name}><TableHead scope="row">{row.name}</TableHead>{row.cells.map((cell,index)=>
      <TableCell key={report.papers[index].id} data-intensity={cell.marks&&cell.complete?Math.min(3,Math.ceil(cell.marks/12)):undefined}>
       {cell.marks===null?'Unknown':marks(cell.marks)+(cell.complete?'':'*')}</TableCell>)}</TableRow>)}
     </TableBody></Table><p className={styles.note}>* Partial evidence. 0 is a confirmed non-appearance in a fully analysed paper.</p>
   </section>
   {selectedTrend&&<section className={styles.panel}><h2>{selectedTrend.name} trend</h2>
    <div className={styles.chart}>{selectedTrend.cells.map((cell,index)=><div key={report.papers[index].id}>
     <strong>{cell.marks===null?'Unknown':marks(cell.marks)+(cell.complete?'':'*')}</strong>
     <div className={styles.bar} data-partial={!cell.complete} style={{height:cell.marks===null?0:Math.round(120*cell.marks/max)}}/>
     <small>{report.papers[index].label}{report.papers[index].series?' · S'+report.papers[index].series:''}</small>
    </div>)}</div><p className={styles.note}>Historical distribution only. It does not predict the next examination.</p>
   </section>}
  </>}
  <section className={styles.panel}><h2>Source papers and coverage</h2>
   {!report.papers.length&&<p>No registered attempts match this selection.</p>}
   <Table label="Source papers" layout="scroll" scrollClassName={styles.scroll} scrollLabel="Scrollable source papers"><TableHeader><TableRow><TableHead scope="col">Paper</TableHead><TableHead scope="col">Evidence</TableHead><TableHead scope="col">Offered marks</TableHead>
    <TableHead scope="col">Compulsory marks</TableHead><TableHead scope="col">Attemptable marks</TableHead></TableRow></TableHeader><TableBody>
    {report.papers.map(paper=><TableRow key={paper.id}><TableHead scope="row">{paper.href?<Link href={paper.href}>{paper.label}</Link>:paper.label}
     {paper.series?' · Series '+paper.series:''}</TableHead><TableCell>{paper.complete?'Fully analysed':paper.rows.length?'Partial':paper.available?'PDF available · analysis pending':'Unavailable'}</TableCell>
     <TableCell>{marks(paper.offered)}</TableCell><TableCell>{marks(paper.compulsory)}</TableCell><TableCell>{marks(paper.attemptable)}</TableCell></TableRow>)}
    </TableBody></Table>
  </section>
 </main>;
}

export async function AcademicWeightage({level='intermediate',params}:{level?:string;params:Record<string,string|string[]|undefined>}){
 const read=(key:string)=>typeof params[key]==='string'?params[key].slice(0,180):'';
 const filters:WeightageFilters={level:['all','intermediate','foundation','final'].includes(level)?level:'intermediate',
  subject:read('subject'),scheme:read('scheme'),source:Object.hasOwn(sourceLabels,read('source'))?read('source'):'PYQ',
  range:['3','all'].includes(read('range'))?read('range'):'6',attempt:read('attempt'),from:numberOf(read('from')),
  to:numberOf(read('to')),target:read('target'),chapter:read('chapter')};
 return <WeightageView model={await getAcademicWeightage(filters)} filters={filters}/>;
}


import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import Link from 'next/link';
import {viewerHref} from '@/lib/resources/preview-navigation';
import {Icon} from '@/components/ui/icon';
import {filterMaterials,intermediateSubjectLabels,type Material,type PdfLink} from '@/lib/resources/material-rows';
import {MobileResourceFilters} from './mobile-resource-filters';
import {PdfCover} from './pdf-cover';
import styles from './academic-catalogue.module.css';

const categories=[['','All materials'],['pyq','Previous Year Papers'],['rtp','Revision Test Papers'],['mtp','Mock Test Papers'],['study','Study material'],
 ['answers','Suggested answers'],['amendments','Amendments'],['mcq','MCQ booklets'],['notes','Revision notes'],['reference','References']];
type Params=Record<string,string|string[]|undefined>;
const param=(params:Params,key:string)=>typeof params[key]==='string'?params[key].slice(0,160):'';
const unique=(values:string[])=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const paperTypes:Record<string,string>={pyq:'PYQ',rtp:'RTP',mtp:'MTP',study:'Study material',
 answers:'Suggested answer',amendments:'Amendment',mcq:'MCQ',notes:'Revision notes',reference:'Reference'};
export function libraryHref(filters:Record<string,string>,changes:Record<string,string>={}){
 return '/resources?'+new URLSearchParams(Object.entries({...filters,...changes}).filter(([,value])=>value));
}
function Documents({links,kind,origin}:{links:PdfLink[];kind:string;origin:string}){
 if(!links.length)return <span className={styles.unavailable}>Unavailable</span>;
 return <div className={styles.documents}>{links.map((link,index)=><div className={styles.file} key={link.view}>
  <Link prefetch={false} className={styles.action} href={viewerHref(link.view,origin)} aria-label={`View ${kind} ${index+1} PDF`}>View PDF{links.length>1?' '+(index+1):''}</Link>
  {link.label&&<small>{link.label}</small>}
  {link.original&&<a className={styles.original} href={link.original} aria-label={`Original source for ${kind} ${index+1}`} title="Original source"><Icon name="link" size={15}/></a>}
 </div>)}</div>;
}

export function AcademicCatalogue({materials,params,defaultLevel,unavailable=false}:{materials:Material[];params:Params;defaultLevel?:string;unavailable?:boolean}){
 const origin='/resources'+(Object.keys(params).length?'?'+new URLSearchParams(Object.entries(params).flatMap(([key,value])=>typeof value==='string'?[[key,value]]:Array.isArray(value)?value.map(item=>[key,item]):[])):'');
 const filters=Object.fromEntries(['level','category','q','group','subject','attempt','series','chapter','topic','sort'].map(key=>[key,param(params,key)]));
 filters.category ||= param(params,'type');
 if(!categories.some(([code])=>code===filters.category))filters.category='';
 filters.level ||= defaultLevel??'intermediate';
 if(!['intermediate','foundation','final','all'].includes(filters.level))filters.level='intermediate';
 const levelRows=materials.filter(row=>filters.level==='all'||row.level===filters.level);
 const groupRows=levelRows.filter(row=>!filters.group||row.group===filters.group);
 const subjectRows=groupRows.filter(row=>!filters.subject||row.subject===filters.subject);
 const preferred=Object.keys(intermediateSubjectLabels);
 const subjects=unique([...groupRows.map(row=>row.subject),...(filters.level==='intermediate'&&!filters.group?preferred:[])])
  .sort((a,b)=>(preferred.indexOf(a)<0?99:preferred.indexOf(a))-(preferred.indexOf(b)<0?99:preferred.indexOf(b)));
 const series=[...new Set(subjectRows.flatMap(row=>row.series?[String(row.series)]:[]))].sort((a,b)=>Number(a)-Number(b));
 const chapters=unique(subjectRows.flatMap(row=>row.chapters));
 const topics=unique(subjectRows.flatMap(row=>row.topics));
 const matches=filterMaterials(materials,{...filters,level:filters.level==='all'?'':filters.level});
 const size=30,last=Math.max(1,Math.ceil(matches.length/size));
 const page=Math.min(last,Math.max(1,Math.floor(Number(param(params,'page')))||1));
 const rows=matches.slice((page-1)*size,page*size);
 const select=(key:string,label:string,values:string[],all:string)=><label key={key}>{label}<select name={key} defaultValue={filters[key]}>
  <option value="">{all}</option>{values.map(value=><option key={value} value={value}>{key==='series'?'Series '+value:value}</option>)}</select></label>;
 return <main className={styles.shell}>
  <h1 className="sr-only">Academic Resource Library</h1>
  <aside className={styles.sidebar} aria-label="Resource filters">
   <nav className={styles.sections} aria-label="Resources">
    <Link className={styles.resourceBack} href="/" aria-label="Back to home"><Icon name="arrow" size={17}/></Link>
    <span aria-current="page"><Icon name="book" size={15}/> Academic Materials</span>
    <Link aria-label="Academic Weightage" href={libraryHref({view:'weightage',level:filters.level,subject:filters.subject})}><Icon name="chart" size={15}/> <span className={styles.weightageLabel}>Academic Weightage</span></Link>
   </nav>
   <nav className={styles.categories} aria-label="Material categories">
    <Link href="/resources/videos"><Icon name="image" size={15}/> Videos</Link>
    {categories.filter(([code])=>!['mcq','notes','reference'].includes(code)||levelRows.some(row=>row.category===code)).map(([code,label])=>
    <Link key={code} aria-current={filters.category===code?'page':undefined} href={libraryHref(filters,{category:code,series:''})}>{label}</Link>)}
   </nav>
   <form className={styles.fields} action="/resources" id="resource-filters">
    <input type="hidden" name="category" value={filters.category}/>
    <input type="hidden" name="subject" value={filters.subject}/>
    <label>Course<select name="level" defaultValue={filters.level}><option value="all">All courses</option>
     <option value="foundation">Foundation</option><option value="intermediate">Intermediate</option><option value="final">Final</option></select></label>
    {select('group','Group',unique(levelRows.map(row=>row.group)),'All groups')}
    {select('attempt','Attempt',unique(subjectRows.map(row=>row.attempt)),'All attempts')}
    {(series.length>0||filters.series)&&select('series','MTP series',series,'All series')}
    {(chapters.length>0||filters.chapter)&&select('chapter','Chapter',chapters,'All chapters')}
    {(topics.length>0||filters.topic)&&select('topic','Topic',topics,'All topics')}
    <button className={styles.apply}>Apply filters</button>
    <Link href={libraryHref({level:filters.level})}>Reset filters</Link>
   </form>
  </aside>
  <section className={styles.content} aria-label="Academic materials">
   <div className={`${styles.search} ${styles.desktopSearch}`}><Icon name="search" size={17}/>
    <input type="search" name="q" form="resource-filters" aria-label="Search academic materials" placeholder="Search academic materials…" defaultValue={filters.q} maxLength={160}/>
    <button form="resource-filters">Search</button>
   </div>
   <nav className={styles.tabs} aria-label="Subjects">
    <Link aria-current={!filters.subject?'page':undefined} href={libraryHref(filters,{subject:'',chapter:'',topic:''})}>All subjects</Link>
    {subjects.map(subject=><Link key={subject} title={subject} aria-current={filters.subject===subject?'page':undefined}
     href={libraryHref(filters,{subject,chapter:'',topic:''})}>{intermediateSubjectLabels[subject]??subject}</Link>)}
   </nav>
   <MobileResourceFilters key={libraryHref(filters)} filters={filters} defaultLevel={defaultLevel??"intermediate"}
    facets={materials.map(({level,group,subject,attempt,series,chapters,topics})=>({level,group,subject,attempt,series,chapters,topics}))}/>
   <div className={styles.sort}><span>{matches.length} {matches.length===1?'material':'materials'}</span>
    <label>Sort by <select name="sort" form="resource-filters" defaultValue={filters.sort||'newest'}>
     <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option>
    </select></label></div>
   <div className={styles.table}>
    <Table label="Study material catalogue" layout="scroll"><TableHeader><TableRow><TableHead scope="col">Material</TableHead>{filters.category!=='answers'&&<TableHead scope="col">{['pyq','rtp','mtp',''].includes(filters.category)?'Question paper / PDF':'Document'}</TableHead>}<TableHead scope="col">Suggested answer</TableHead></TableRow></TableHeader>
     <TableBody>{rows.map(row=>{
      const document=(filters.category==='answers'?row.answers[0]:row.paper??row.answers[0]);
      const title=row.attempt||row.title;
      const detail=row.attempt&&row.title!==row.attempt&&
       !(row.title.startsWith(row.subject)&&row.title.endsWith(row.attempt))?row.title:'';
      const type=filters.category==='answers'?'answers':row.category;
      return <TableRow key={row.id}><TableHead scope="row">
       <div className={styles.material}>
        {document&&<Link prefetch={false} href={viewerHref(document.view,origin)} className={styles.coverLink}
         aria-label={`View ${row.title} PDF cover`}><PdfCover source={document.coverSource}/></Link>}
        <div className={styles.materialText}>
         <div className={styles.materialTitle}><span>{title}</span>
          {paperTypes[type]&&<span className={styles.type} data-type={type}>{paperTypes[type]}</span>}
         </div>
         <small>{[detail,row.subject,row.seriesLabel||(row.series?'Series '+row.series:'')].filter(Boolean).join(' · ')}</small>
        </div>
       </div></TableHead>
       {filters.category!=='answers'&&<TableCell>{row.category==='answers'?<span className={styles.unavailable}>—</span>:<Documents origin={origin} links={row.paper?[row.paper]:[]} kind="document"/>}</TableCell>}
       <TableCell>{['pyq','rtp','mtp','answers'].includes(row.category)||row.answers.length?<Documents origin={origin} links={row.answers} kind="answer"/>:<span className={styles.unavailable}>—</span>}</TableCell>
      </TableRow>;
     })}</TableBody></Table>
    {!rows.length&&<p className={styles.empty}>{unavailable?'The catalogue is temporarily unavailable.':'No published materials match these filters.'}{' '}<Link href={unavailable?libraryHref(filters):libraryHref({level:filters.level})}>{unavailable?'Retry':'Reset filters'}</Link></p>}
   </div>
   {last>1&&<nav className={styles.paging} aria-label="Material pages">
    {page>1&&<Link href={libraryHref(filters,{page:String(page-1)})}>Previous</Link>}<span>Page {page} of {last}</span>
    {page<last&&<Link href={libraryHref(filters,{page:String(page+1)})}>Next</Link>}</nav>}
  </section>
 </main>;
}


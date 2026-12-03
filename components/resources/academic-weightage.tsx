import Link from 'next/link';
import {academicWeightage} from '@/lib/resources/academic-catalogue';
import {libraryHref} from './academic-catalogue';
import styles from './academic-catalogue.module.css';

export async function AcademicWeightage({level='intermediate',subject=''}:{level?:string;subject?:string}){
 const rows=await academicWeightage(level,subject);
 const subjects=[...new Set(rows.map(row=>row.subject))];
 return <main className={styles.weightage}>
  <Link href={libraryHref({level,subject})}>Back to materials</Link>
  <h1>Chapter &amp; Topic Weightage</h1>
  <p>Shares of tagged marks from registered previous-year papers. Coverage depends on verified question tags.</p>
  {!subjects.length&&<p>No verified marks are available for this selection.</p>}
  {subjects.map(name=>{
   const entries=rows.filter(row=>row.subject===name);
   const total=entries.reduce((sum,row)=>sum+row.marks,0);
   const chapters=new Map<string,number>();
   for(const row of entries)chapters.set(row.chapter,(chapters.get(row.chapter)??0)+row.marks);
   return <section key={name}><h2>{name}</h2><div className={styles.table}><table>
    <thead><tr><th scope="col">Chapter / topic</th><th scope="col">Tagged marks</th><th scope="col">Share</th></tr></thead>
    <tbody>{[...chapters].sort((a,b)=>b[1]-a[1]).flatMap(([chapter,marks])=>[
     <tr key={chapter}><th scope="row">{chapter||'Chapter unavailable'}</th><td>{marks/2}</td><td>{Math.round(100*marks/total)}%</td></tr>,
     ...entries.filter(row=>row.chapter===chapter).map(row=><tr key={chapter+'|'+row.topic}><td><small>{row.topic??'No primary topic recorded'}</small></td>
      <td>{row.marks/2}</td><td>{Math.round(100*row.marks/total)}%</td></tr>),
    ])}</tbody>
   </table></div></section>;
  })}
 </main>;
}

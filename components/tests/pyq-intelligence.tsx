import Link from 'next/link';
import {pyqIntelligence} from '@/lib/tests/centre-intelligence';
import {resourceLevels} from '@/lib/resources/curated-types';
import styles from '@/components/questions/question-bank.module.css';

export async function PyqIntelligence({level}:{level:string}){
 const year=new Date().getUTCFullYear();
 const {coverage,chapters}=await pyqIntelligence(level,year);
 return <main className={styles.bank}>
  <Link href={`/resources/practice?level=${level}`}>Chapter practice</Link>
  <h1 className="sr-only">Previous-year paper trends</h1>
  <nav aria-label="CA level" className={styles.row}>{resourceLevels.map(item=>(
   <Link key={item} aria-current={item===level?'page':undefined} className={styles.sticker} href={`?view=pyq&level=${item}`}>{item[0].toUpperCase()+item.slice(1)}</Link>
  ))}</nav>
  <p>Published coverage for {year-14}-{year}. Weightage uses marks from questions linked to verified papers. Partial tagging can change the percentages. Past appearances do not predict future exams.</p>
  {!coverage.length&&<p>No published previous-year papers for this level in the selected window.</p>}
  {coverage.map(entry=>{
   const topics=chapters.filter(row=>row.scheme===entry.scheme&&row.subject.toLowerCase()===entry.subject.toLowerCase());
   const tagged=topics.reduce((sum,row)=>sum+row.questions,0);
   return <section className={styles.card} key={JSON.stringify([entry.scheme,entry.subject])}>
    <h2>{entry.subject} � {entry.scheme}</h2>
    <p>{entry.papers} published {entry.papers===1?'paper':'papers'} � {tagged} linked {tagged===1?'question':'questions'}</p>
    <p>Years available {entry.years.split(',').map(Number).sort((a,b)=>a-b).join(', ')}</p>
    {!topics.length&&<p>Chapter weightage will appear once questions are linked to these papers.</p>}
    {!!topics.length&&<ul>{topics.map(topic=><li key={topic.chapter}>
     <Link href={`/resources/practice?${new URLSearchParams({level,subject:topic.subject,chapter:topic.chapter})}`}>{topic.chapter}</Link>
     {' � '}{Math.round(100*topic.marks_half/topic.total_half)}% of tagged marks � {topic.questions} {topic.questions===1?'question':'questions'} in {topic.papers} {topic.papers===1?'paper':'papers'} across {topic.years} {topic.years===1?'year':'years'} � last tagged {topic.last_year}
    </li>)}</ul>}
   </section>;
  })}
 </main>;
}

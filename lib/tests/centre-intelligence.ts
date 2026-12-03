import 'server-only';

import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import type {Content} from '@/lib/questions/content';
import {centreReviewAccess} from './centre-service';

export async function revisionEvidence(userId:string,level:string) {
 if(!await centreReviewAccess(userId))return null;
 const result=await db().prepare(`WITH ranked AS (
  SELECT q.question_id,q.revision,q.subject,q.chapter,q.scheme,q.title,q.resource_id,q.source_page,q.source_paper_key,
   m.attempt_id,m.earned_half,m.max_half,m.updated_at,m.awards,q.content,
   ROW_NUMBER() OVER(PARTITION BY q.question_id ORDER BY m.updated_at DESC,m.attempt_id DESC) AS latest
  FROM centre_self_marks m
  JOIN centre_attempts a ON a.id=m.attempt_id AND a.user_id=m.user_id
  JOIN centre_tests t ON t.id=a.test_id
  JOIN json_each(t.items) i ON json_extract(i.value,'$.id')=m.question_id
  JOIN question_versions q ON q.question_id=m.question_id AND q.revision=json_extract(i.value,'$.revision')
  WHERE m.user_id=? AND q.level=? AND m.max_half>0 AND json_type(m.awards)='array'
 )
 SELECT ranked.*,r.id AS paper_id FROM ranked
 LEFT JOIN curated_resources r ON r.id=ranked.resource_id AND r.state='published' AND r.paper_key=ranked.source_paper_key
 WHERE latest=1 ORDER BY updated_at DESC,question_id LIMIT 100`).bind(userId,level).all<{
  question_id:string;revision:number;subject:string;chapter:string;scheme:string;title:string;source_page:number|null;
  attempt_id:string;earned_half:number;max_half:number;updated_at:number;paper_id:string|null;awards:string;content:string;
 }>();
 return (result.results??[]).map(({awards,content,...row})=>{
  const marks=JSON.parse(awards) as (number[]|null)[];
  const parts=(JSON.parse(content) as Content).parts;
  const gaps=parts.flatMap((part,index)=>{
   const awarded=marks[index];
   return awarded?part.rubric.filter((step,i)=>awarded[i]<step.marks*2).map(step=>step.criterion):[];
  }).slice(0,3);
  return {...row,gaps};
 });
}

export async function pyqIntelligence(level:string,year:number) {
 const [coverage,chapters]=await Promise.all([
  db().prepare(`SELECT scheme,subject,COUNT(*) AS papers,MIN(year) AS first_year,MAX(year) AS last_year,
   group_concat(DISTINCT year) AS years FROM curated_resources
   WHERE state='published' AND category='pyq' AND level=? AND year BETWEEN ? AND ?
   GROUP BY scheme,subject ORDER BY scheme,subject`).bind(level,year-14,year)
   .all<{scheme:string;subject:string;papers:number;first_year:number;last_year:number;years:string}>(),
  db().prepare(`WITH linked AS (
    SELECT q.*,r.year,r.scheme AS paper_scheme,r.subject AS paper_subject,
     ROW_NUMBER() OVER(PARTITION BY q.resource_id,q.source_page,LOWER(TRIM(q.source_number))
      ORDER BY q.published_at DESC,q.revision DESC,q.question_id) AS source_rank
    FROM question_versions q JOIN curated_resources r ON r.id=q.resource_id AND r.paper_key=q.source_paper_key
    WHERE r.state='published' AND r.category='pyq' AND r.level=? AND q.level=r.level
      AND r.year BETWEEN ? AND ? AND q.state='published' AND q.source_number IS NOT NULL
  ), chapter_totals AS (
    SELECT paper_scheme AS scheme,paper_subject AS subject,chapter,COUNT(*) AS questions,COUNT(DISTINCT resource_id) AS papers,
     COUNT(DISTINCT year) AS years,MAX(year) AS last_year,SUM(marks_half) AS marks_half
    FROM linked WHERE source_rank=1 GROUP BY paper_scheme,paper_subject,chapter
  )
  SELECT *,SUM(marks_half) OVER(PARTITION BY scheme,subject) AS total_half
  FROM chapter_totals ORDER BY scheme,subject,marks_half DESC,chapter`).bind(level,year-14,year)
   .all<{scheme:string;subject:string;chapter:string;questions:number;papers:number;years:number;last_year:number;marks_half:number;total_half:number}>(),
 ]);
 return {coverage:coverage.results??[],chapters:chapters.results??[]};
}


export async function examIntelligence(level:string,category:string,year:number) {
 const database=db();
 const [papers,evidence]=await Promise.all([
  database.prepare(`SELECT id,subject,scheme,year,session,title FROM curated_resources
   WHERE state='published' AND category=? AND level=? AND year BETWEEN ? AND ?
   ORDER BY year DESC,session,subject,title`).bind(category,level,year-14,year).all<{
    id:string;subject:string;scheme:string;year:number;session:string;title:string;
   }>(),
  database.prepare(`WITH linked AS (
   SELECT q.question_id,q.revision,q.title,q.chapter,q.marks_half,q.resource_id,q.source_page,q.source_number,q.content,
    ROW_NUMBER() OVER(PARTITION BY q.resource_id,q.source_page,LOWER(TRIM(q.source_number))
     ORDER BY q.published_at DESC,q.revision DESC,q.question_id) AS source_rank
   FROM question_versions q JOIN curated_resources r ON r.id=q.resource_id AND r.paper_key=q.source_paper_key
   WHERE r.state='published' AND r.category=? AND r.level=? AND q.level=r.level
     AND r.year BETWEEN ? AND ? AND q.state='published' AND TRIM(q.source_number)<>''
  )
  SELECT question_id,revision,title,chapter,marks_half,resource_id,source_page,source_number,
    DENSE_RANK() OVER(ORDER BY chapter COLLATE NOCASE,content) AS exact_match
  FROM linked WHERE source_rank=1 ORDER BY chapter,title`).bind(category,level,year-14,year).all<{
   question_id:string;revision:number;title:string;chapter:string;marks_half:number;
   resource_id:string;source_page:number;source_number:string;exact_match:number;
  }>(),
 ]);
 return {papers:papers.results??[],evidence:evidence.results??[]};
}

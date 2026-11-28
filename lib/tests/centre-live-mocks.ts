import 'server-only';

import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';

export function liveMock(testId:string){
 return db().prepare('SELECT starts_at,ends_at,published_at FROM centre_live_mocks WHERE test_id=?')
  .bind(testId).first<{starts_at:number;ends_at:number;published_at:number|null}>();
}

export function registerLiveMock(testId:string,userId:string){
 return db().prepare(`INSERT INTO centre_live_registrations(test_id,user_id,alias)
  SELECT test_id,?2,?3 FROM centre_live_mocks WHERE test_id=?1 AND starts_at>?4
  ON CONFLICT(test_id,user_id) DO NOTHING RETURNING alias`).bind(testId,userId,crypto.randomUUID().slice(0,12),Date.now()).first();
}

export async function scheduleLiveMock(testId:string,start:number,actor:string){
 return db().prepare(`INSERT INTO centre_live_mocks(test_id,starts_at,ends_at,scheduled_by)
  SELECT t.id,?2,?2+t.duration*60000,?3 FROM centre_tests t
  WHERE t.id=?1 AND t.kind='mock' AND t.owner_id IS NULL AND json_array_length(t.items)>0 AND ?2>?4
   AND NOT EXISTS (SELECT 1 FROM centre_attempts WHERE test_id=t.id)
   AND NOT EXISTS(SELECT 1 FROM json_each(t.items) WHERE json_type(value,'$.options') IS NOT 'array'
    OR json_type(value,'$.correct') IS NOT 'integer')
  ON CONFLICT(test_id) DO NOTHING RETURNING test_id`).bind(testId,start,actor,Date.now()).first();
}

export function publishLiveMock(testId:string){
 return db().prepare('UPDATE centre_live_mocks SET published_at=?2 WHERE test_id=?1 AND ends_at<=?2 AND published_at IS NULL RETURNING test_id')
  .bind(testId,Date.now()).first();
}

type MockRow={test_id:string;title:string;level:string;starts_at:number;ends_at:number;published_at:number|null;registered:string|null;attempt_id:string|null};

export async function liveMocks(userId:string,level:string){
 const r=await db().prepare(`SELECT l.*,t.title,t.level,r.alias AS registered,a.id AS attempt_id
  FROM centre_live_mocks l JOIN centre_tests t ON t.id=l.test_id
  LEFT JOIN centre_live_registrations r ON r.test_id=l.test_id AND r.user_id=?1
  LEFT JOIN centre_attempts a ON a.test_id=l.test_id AND a.user_id=?1
  WHERE t.level=?2 ORDER BY l.starts_at DESC LIMIT 50`).bind(userId,level).all<MockRow>();
 return r.results??[];
}

export async function liveMockAdmin(){
 const r=await db().prepare(`SELECT t.id,t.title,t.level,t.duration,l.starts_at,l.ends_at,l.published_at
  FROM centre_tests t LEFT JOIN centre_live_mocks l ON l.test_id=t.id
  WHERE t.kind='mock' AND t.owner_id IS NULL ORDER BY t.published_at DESC LIMIT 100`)
  .all<{id:string;title:string;level:string;duration:number;starts_at:number|null;ends_at:number|null;published_at:number|null}>();
 return r.results??[];
}

const eligible=`SELECT a.user_id,a.score_half,a.answers,r.alias
  FROM centre_live_mocks l JOIN centre_attempts a ON a.test_id=l.test_id
  JOIN centre_live_registrations r ON r.test_id=a.test_id AND r.user_id=a.user_id
  WHERE l.test_id=?1 AND l.published_at IS NOT NULL AND a.mode='exam'
    AND a.submitted_at>=l.starts_at AND a.submitted_at<a.deadline AND a.submitted_at<l.ends_at
    AND a.score_half IS NOT NULL AND EXISTS(SELECT 1 FROM json_each(a.answers))`;

export async function liveMockResults(testId:string,viewer:string){
 const database=db();
 const [scores,leaders]=await Promise.all([
  database.prepare(`WITH eligible AS (${eligible}), ranked AS (
   SELECT user_id,alias,score_half,RANK() OVER(ORDER BY score_half DESC) AS rank,
    COUNT(*) OVER() AS cohort,
    COUNT(*) OVER(ORDER BY score_half GROUPS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS lower
   FROM eligible)
   SELECT alias,score_half,rank,cohort,lower,user_id=?2 AS own FROM ranked
   WHERE rank<=20 OR user_id=?2 ORDER BY own DESC,rank,alias LIMIT 101`).bind(testId,viewer)
   .all<{alias:string;score_half:number;rank:number;cohort:number;lower:number;own:number}>(),
  database.prepare(`WITH eligible AS (${eligible}), items AS (
   SELECT q.subject,q.question_id,q.marks_half,CAST(json_extract(i.value,'$.correct') AS TEXT) AS correct
   FROM centre_tests t JOIN json_each(t.items) i JOIN question_versions q
     ON q.question_id=json_extract(i.value,'$.id') AND q.revision=json_extract(i.value,'$.revision')
   WHERE t.id=?1
  ), totals AS (
   SELECT subject,alias,SUM(CASE WHEN json_extract(answers,'$."'||question_id||'"')=correct THEN marks_half ELSE 0 END) AS score_half
   FROM eligible CROSS JOIN items GROUP BY subject,alias
  ), ranked AS (
   SELECT *,RANK() OVER(PARTITION BY subject ORDER BY score_half DESC) AS rank FROM totals
  ) SELECT subject,alias,score_half FROM ranked WHERE rank=1 AND score_half>0 ORDER BY subject,alias LIMIT 100`).bind(testId)
   .all<{subject:string;alias:string;score_half:number}>(),
 ]);
 return {scores:scores.results??[],leaders:leaders.results??[]};
}

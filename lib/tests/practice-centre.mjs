const resultRows = `WITH owned AS (
  SELECT a.id,a.deadline,a.submitted_at,t.title,t.kind,
    CASE WHEN a.submitted_at IS NOT NULL AND (l.test_id IS NULL OR l.published_at IS NOT NULL)
      THEN a.score_half END AS score,
    l.test_id IS NOT NULL AND l.published_at IS NULL AS embargoed,
    t.items
  FROM centre_attempts a JOIN centre_tests t ON t.id=a.test_id
  LEFT JOIN centre_live_mocks l ON l.test_id=t.id
  WHERE a.user_id=?1 AND a.mode='exam'
), results AS (
  SELECT id,deadline,submitted_at,title,kind,score,embargoed,
    CASE WHEN score IS NOT NULL THEN (
      SELECT CASE WHEN COUNT(*)=COUNT(q.marks_half) THEN SUM(q.marks_half) END
      FROM json_each(owned.items) i
      LEFT JOIN question_versions q ON q.question_id=json_extract(i.value,'$.id')
        AND q.revision=json_extract(i.value,'$.revision')
      WHERE json_type(i.value,'$.options')='array'
    ) END AS possible
  FROM owned
)`;

export const catalogueKinds = { quick: "chapter", chapter: "chapter", multiple: "subject", mock: "mock" };

export async function readPracticeCentre(db,{user,level,view,now=Date.now()}) {
  const rows=async(sql,...values)=>(await db.prepare(sql).bind(...values).all()).results??[];
  const kind=Object.hasOwn(catalogueKinds,view)?catalogueKinds[view]:null;
  const [stats,recent,resume,upcoming,catalogue]=await Promise.all([
    user?rows(resultRows+` SELECT COUNT(submitted_at) AS taken,
      AVG(CASE WHEN possible>0 THEN 100.0*score/possible END) AS average,
      MAX(CASE WHEN possible>0 THEN 100.0*score/possible END) AS best FROM results`,user):[],
    user?rows(resultRows+` SELECT * FROM results WHERE submitted_at IS NOT NULL ORDER BY submitted_at DESC,id LIMIT ?2`,user,view==="results"?30:5):[],
    user?rows(`SELECT a.id,t.title,a.deadline FROM centre_attempts a JOIN centre_tests t ON t.id=a.test_id
      LEFT JOIN centre_live_mocks l ON l.test_id=t.id WHERE a.user_id=?1 AND a.submitted_at IS NULL
      AND a.deadline>?2 AND (l.test_id IS NULL OR (l.starts_at<=?2 AND l.ends_at>?2))
      ORDER BY a.deadline,a.id LIMIT 1`,user,now):[],
    user?rows(`SELECT t.id,t.title,t.duration,l.starts_at,(
      SELECT CASE WHEN COUNT(*)=COUNT(q.marks_half) THEN SUM(q.marks_half) END FROM json_each(t.items) i
      LEFT JOIN question_versions q ON q.question_id=json_extract(i.value,'$.id')
        AND q.revision=json_extract(i.value,'$.revision')
    ) AS marks_half FROM centre_live_mocks l JOIN centre_tests t ON t.id=l.test_id
      WHERE t.level=?1 AND t.owner_id IS NULL AND l.cancelled_at IS NULL AND l.starts_at>?2 ORDER BY l.starts_at,t.id LIMIT 1`,level,now):[],
    user&&kind?rows(`SELECT t.id,t.title,t.duration FROM centre_tests t WHERE t.level=?1 AND t.kind=?2 AND t.owner_id IS NULL
      AND NOT EXISTS(SELECT 1 FROM centre_live_mocks l WHERE l.test_id=t.id)
      AND NOT EXISTS(SELECT 1 FROM cp_test_papers p JOIN cp_test_templates b ON (b.id,b.revision)=(p.template_id,p.template_revision)
        WHERE p.test_id=t.id AND json_extract(b.blueprint,'$.source.automated')=1)
      AND (?3<>'quick' OR t.duration<=30)
      AND (?3<>'multiple' OR (SELECT COUNT(DISTINCT q.chapter) FROM json_each(t.items) i
        JOIN question_versions q ON q.question_id=json_extract(i.value,'$.id') AND q.revision=json_extract(i.value,'$.revision'))>1)
      ORDER BY t.published_at DESC,t.id LIMIT 50`,level,kind,view):[],
  ]);
  return {stats:stats[0]??null,recent,resume:resume[0]??null,upcoming:upcoming[0]??null,catalogue};
}

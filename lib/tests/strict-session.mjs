export const databaseClock = "CAST(unixepoch('subsec')*1000 AS INTEGER)";

// One guarded statement scores the persisted responses and closes the attempt.
// Its WHERE clause is also checked on refresh and on the scheduled sweep.
export async function finalizeExpiredExams(db, owner = null, attemptId = null) {
  return db.prepare(`UPDATE centre_attempts AS a SET
    submitted_at=deadline,close_reason='expired',revision=revision+1,
    score_half=CASE WHEN a.upload_only=1 THEN NULL ELSE (SELECT CASE WHEN COUNT(*)=0 THEN NULL ELSE COALESCE(SUM(
      CASE WHEN json_extract(a.answers,'$."'||q.question_id||'"')=CAST(
        CASE WHEN p.test_id IS NULL OR json_extract(i.value,'$.correct') IS NOT NULL THEN json_extract(i.value,'$.correct')
        ELSE (SELECT (SELECT count(*) FROM cp_mcq_options prior
          WHERE (prior.question_id,prior.revision,prior.part_key)=(correct.question_id,correct.revision,correct.part_key)
           AND prior.ordinal<correct.ordinal)
          FROM cp_answer_keys k JOIN cp_mcq_options correct
            ON (correct.question_id,correct.revision,correct.part_key,correct.option_key)=
               (k.question_id,k.question_revision,k.part_key,k.option_key)
          WHERE k.answer_id=p.answer_id GROUP BY k.answer_id HAVING count(*)=1)
        END AS TEXT)
      THEN COALESCE(p.marks_half,q.marks_half) ELSE 0 END),0) END
      FROM centre_tests t JOIN json_each(t.items) i
      JOIN question_versions q ON (q.question_id,q.revision)=(json_extract(i.value,'$.id'),json_extract(i.value,'$.revision'))
      LEFT JOIN cp_test_paper_items p ON p.test_id=t.id AND (p.question_id,p.question_revision)=(q.question_id,q.revision)
      WHERE t.id=a.test_id AND json_type(i.value,'$.options')='array') END
    WHERE a.submitted_at IS NULL AND a.mode='exam' AND a.deadline<=${databaseClock}
    AND a.id IN (SELECT id FROM centre_attempts WHERE mode='exam' AND submitted_at IS NULL AND deadline<=${databaseClock}
      AND (?1 IS NULL OR user_id=?1) AND (?2 IS NULL OR id=?2) ORDER BY deadline,id LIMIT 100)`)
    .bind(owner,attemptId).run();
}

export function hasRecoveredDraft(draft, revision) {
  return draft!==null&&typeof draft==="object"&&draft.revision===revision&&draft.answers!==null
    &&typeof draft.answers==="object"&&!Array.isArray(draft.answers)
    && Object.values(draft.answers).every(value=>typeof value==="string");
}

export function remainingSeconds(deadline,serverAt,elapsed) {
  return Math.max(0,Math.ceil((deadline-serverAt-Math.max(0,elapsed))/1000));
}

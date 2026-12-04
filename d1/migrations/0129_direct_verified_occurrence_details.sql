-- Read marks and page ranges from the exact submission revision staff verified.
-- A duplicate source claim is ambiguous and therefore has no inferred allocation.
CREATE VIEW cp_direct_verified_occurrence_details AS
WITH claims AS (
  SELECT question_id, revision, value AS claim FROM cp_direct_question_submissions,
    json_each(json_array(COALESCE(json_extract(source_json,'$.primary'),json(source_json))))
  UNION ALL
  SELECT question_id, revision, value FROM cp_direct_question_submissions,
    json_each(source_json,'$.history')
), matches AS (
  SELECT o.id, c.claim
  FROM cp_direct_verified_occurrences o JOIN claims c
  ON c.question_id=o.question_id AND c.revision=o.question_revision
    AND json_extract(c.claim,'$.type')=o.source_type
    AND json_extract(c.claim,'$.attemptId') IS o.attempt_id
    AND json_extract(c.claim,'$.series') IS o.series_number
    AND json_extract(c.claim,'$.originalNumber')=o.original_number
    AND json_extract(c.claim,'$.referenceUrl')=o.reference_url
)
SELECT v.id AS occurrence_id, v.question_id, v.question_revision,
  CASE WHEN count(m.claim)=1 THEN max(json_extract(m.claim,'$.marksHalf')) END AS marks_half,
  CASE WHEN count(m.claim)=1 THEN max(json_extract(m.claim,'$.page')) END AS page_start,
  CASE WHEN count(m.claim)=1 THEN max(json_extract(m.claim,'$.pageEnd')) END AS page_end
FROM cp_verified_question_source_occurrences v LEFT JOIN matches m ON m.id=v.id
WHERE v.original_file_id IS NULL
GROUP BY v.id,v.question_id,v.question_revision;

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit) VALUES('0129','direct_verified_occurrence_details','direct-question-phase1');

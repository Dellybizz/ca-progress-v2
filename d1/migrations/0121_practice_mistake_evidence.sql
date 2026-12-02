ALTER TABLE cp_practice_self_assessments ADD COLUMN mistake_rating TEXT
  CHECK(mistake_rating IN ('partially_correct','incorrect'));
ALTER TABLE cp_practice_self_assessments ADD COLUMN mistake_ms INTEGER
  CHECK(mistake_ms IS NULL OR (typeof(mistake_ms)='integer' AND mistake_ms>=0));
UPDATE cp_practice_self_assessments SET mistake_rating=rating WHERE rating IN ('partially_correct','incorrect');
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0121','Preserve student-flagged Practice mistake evidence','practice-phase-2-07');

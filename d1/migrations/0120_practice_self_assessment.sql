CREATE TABLE cp_practice_self_assessments (
  item_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  answer_id TEXT NOT NULL REFERENCES cp_answer_versions(id),
  rating TEXT CHECK(rating IN ('fully_correct','mostly_correct','partially_correct','incorrect')),
  marks_half INTEGER CHECK(marks_half IS NULL OR (typeof(marks_half)='integer' AND marks_half BETWEEN 0 AND 400)),
  confidence INTEGER CHECK(confidence IS NULL OR (typeof(confidence)='integer' AND confidence BETWEEN 1 AND 5)),
  FOREIGN KEY(item_id,user_id) REFERENCES cp_practice_session_items(id,user_id) ON DELETE CASCADE
);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0120','Private optional practice self-assessments','practice-phase-2-04');

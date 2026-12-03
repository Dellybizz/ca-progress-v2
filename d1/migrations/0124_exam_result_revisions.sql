CREATE TABLE cp_exam_result_revisions (
  attempt_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  test_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision > 0),
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  created_at_ms INTEGER NOT NULL,
  PRIMARY KEY(attempt_id,revision),
  FOREIGN KEY(attempt_id,user_id,test_id) REFERENCES centre_attempts(id,user_id,test_id) ON DELETE CASCADE
);
CREATE TRIGGER cp_exam_result_revision_immutable BEFORE UPDATE ON cp_exam_result_revisions
BEGIN SELECT RAISE(ABORT,'Exam result revisions are immutable'); END;
CREATE TRIGGER cp_exam_result_revision_submitted BEFORE INSERT ON cp_exam_result_revisions
WHEN NOT EXISTS(SELECT 1 FROM centre_attempts a WHERE a.id=NEW.attempt_id AND a.user_id=NEW.user_id
  AND a.test_id=NEW.test_id AND a.submitted_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'Exam must be submitted before evaluation'); END;
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0124','Versioned examination evaluation results','examination-results-phase-3-05');

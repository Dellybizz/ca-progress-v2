ALTER TABLE centre_attempts ADD COLUMN started_at_ms INTEGER;
ALTER TABLE centre_attempts ADD COLUMN close_reason TEXT CHECK(close_reason IN ('submitted','expired'));
CREATE TABLE cp_strict_exam_accommodations (
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  test_id TEXT NOT NULL REFERENCES centre_tests(id) ON DELETE CASCADE,
  extra_minutes INTEGER NOT NULL CHECK(typeof(extra_minutes)='integer' AND extra_minutes BETWEEN 1 AND 180),
  PRIMARY KEY(user_id,test_id)
);
CREATE INDEX cp_strict_exam_expiry ON centre_attempts(deadline) WHERE mode='exam' AND submitted_at IS NULL;
CREATE TRIGGER cp_strict_exam_started AFTER INSERT ON centre_attempts WHEN NEW.mode='exam'
BEGIN
  UPDATE centre_attempts SET started_at_ms=CAST(unixepoch('subsec')*1000 AS INTEGER) WHERE id=NEW.id;
END;
CREATE TRIGGER cp_strict_exam_clock_immutable BEFORE UPDATE OF started_at_ms,deadline,test_id,user_id,mode ON centre_attempts
WHEN OLD.mode='exam' AND OLD.started_at_ms IS NOT NULL AND
 (NEW.started_at_ms IS NOT OLD.started_at_ms OR NEW.deadline IS NOT OLD.deadline OR NEW.test_id IS NOT OLD.test_id
 OR NEW.user_id IS NOT OLD.user_id OR NEW.mode IS NOT OLD.mode)
BEGIN SELECT RAISE(ABORT,'Strict examination clock and paper identity are immutable'); END;
CREATE TRIGGER cp_strict_exam_response_lock BEFORE UPDATE OF answers,locked_questions,submitted_at,close_reason ON centre_attempts
WHEN OLD.mode='exam' AND ((OLD.submitted_at IS NOT NULL AND
 (NEW.answers IS NOT OLD.answers OR NEW.locked_questions IS NOT OLD.locked_questions
 OR NEW.submitted_at IS NOT OLD.submitted_at OR NEW.close_reason IS NOT OLD.close_reason))
 OR (OLD.deadline<=CAST(unixepoch('subsec')*1000 AS INTEGER) AND
 (NEW.answers IS NOT OLD.answers OR NEW.locked_questions IS NOT OLD.locked_questions)))
BEGIN SELECT RAISE(ABORT,'Strict examination responses are locked'); END;
CREATE TRIGGER cp_strict_exam_attempt_paper_immutable BEFORE UPDATE OF items,duration ON centre_tests
WHEN EXISTS(SELECT 1 FROM centre_attempts WHERE test_id=OLD.id AND mode='exam' AND started_at_ms IS NOT NULL)
 AND (NEW.items IS NOT OLD.items OR NEW.duration IS NOT OLD.duration)
BEGIN SELECT RAISE(ABORT,'An examination attempt has pinned this paper'); END;
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0122','Strict exam start and deadline integrity','strict-exam-phase-3-03');

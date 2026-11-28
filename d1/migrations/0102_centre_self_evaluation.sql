ALTER TABLE centre_attempts ADD COLUMN mode TEXT NOT NULL DEFAULT 'exam' CHECK(mode IN ('exam','practice'));
ALTER TABLE centre_attempts ADD COLUMN locked_questions TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(locked_questions));
DROP INDEX centre_one_active;
CREATE UNIQUE INDEX centre_one_active ON centre_attempts(user_id,test_id,mode) WHERE submitted_at IS NULL;
CREATE TABLE centre_self_marks (
 attempt_id TEXT NOT NULL, user_id TEXT NOT NULL, question_id TEXT NOT NULL,
 awards TEXT NOT NULL CHECK(json_valid(awards)), earned_half INTEGER NOT NULL, max_half INTEGER NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(attempt_id,question_id),
 FOREIGN KEY(attempt_id,user_id) REFERENCES centre_attempts(id,user_id) ON DELETE CASCADE
);
CREATE INDEX centre_self_marks_owner ON centre_self_marks(user_id,updated_at DESC);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0102','test centre self evaluation','test-centre-phase-4');

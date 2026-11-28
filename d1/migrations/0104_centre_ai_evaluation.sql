CREATE TABLE centre_ai_evaluations (
 attempt_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 question_id TEXT NOT NULL,
 request_id TEXT NOT NULL,
 started_at INTEGER NOT NULL,
 result TEXT CHECK(result IS NULL OR json_valid(result)),
 PRIMARY KEY(attempt_id,question_id),
 FOREIGN KEY(attempt_id,user_id) REFERENCES centre_attempts(id,user_id) ON DELETE CASCADE
);
CREATE INDEX centre_ai_daily_usage ON centre_ai_evaluations(user_id,started_at);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0104','opt-in Test Centre AI feedback','test-centre-phase-6');

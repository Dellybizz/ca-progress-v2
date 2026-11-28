CREATE TABLE centre_tests (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, level TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('chapter','subject','mock')),
 duration INTEGER NOT NULL CHECK(duration BETWEEN 1 AND 300),
 items TEXT NOT NULL CHECK(json_valid(items)),
 actor_id TEXT NOT NULL, published_at TEXT NOT NULL
);
CREATE INDEX centre_tests_level ON centre_tests(level,published_at DESC);
CREATE TABLE centre_attempts (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 test_id TEXT NOT NULL REFERENCES centre_tests(id), deadline INTEGER NOT NULL,
 answers TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(answers)),
 revision INTEGER NOT NULL DEFAULT 0, submitted_at INTEGER, score_half INTEGER,
 UNIQUE(id,user_id)
);
CREATE UNIQUE INDEX centre_one_active ON centre_attempts(user_id,test_id) WHERE submitted_at IS NULL;
CREATE INDEX centre_attempts_owner ON centre_attempts(user_id,deadline DESC);
CREATE TABLE centre_scripts (
 id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL, user_id TEXT NOT NULL, mime TEXT NOT NULL,
 FOREIGN KEY(attempt_id,user_id) REFERENCES centre_attempts(id,user_id) ON DELETE CASCADE
);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0101','timed test centre','test-centre-phase-3');

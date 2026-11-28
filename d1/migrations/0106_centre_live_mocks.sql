CREATE TABLE centre_live_mocks (
 test_id TEXT PRIMARY KEY REFERENCES centre_tests(id) ON DELETE CASCADE,
 starts_at INTEGER NOT NULL,
 ends_at INTEGER NOT NULL CHECK(ends_at>starts_at),
 published_at INTEGER,
 scheduled_by TEXT NOT NULL
);
CREATE TABLE centre_live_registrations (
 test_id TEXT NOT NULL REFERENCES centre_live_mocks(test_id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 alias TEXT NOT NULL,
 PRIMARY KEY(test_id,user_id),
 UNIQUE(test_id,alias)
);
CREATE TRIGGER centre_live_one_exam BEFORE INSERT ON centre_attempts
WHEN EXISTS (SELECT 1 FROM centre_live_mocks WHERE test_id=NEW.test_id)
 AND (NEW.mode<>'exam' OR EXISTS(SELECT 1 FROM centre_attempts WHERE user_id=NEW.user_id AND test_id=NEW.test_id)
  OR NOT EXISTS (SELECT 1 FROM centre_live_registrations r JOIN centre_live_mocks l ON l.test_id=r.test_id
    WHERE r.test_id=NEW.test_id AND r.user_id=NEW.user_id
    AND CAST(unixepoch('subsec')*1000 AS INTEGER)>=l.starts_at AND CAST(unixepoch('subsec')*1000 AS INTEGER)<l.ends_at
    AND NEW.deadline<=l.ends_at))
BEGIN SELECT RAISE(ABORT,'Live mock attempt unavailable'); END;
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0106','scheduled Test Centre live mocks','test-centre-phase-8');

CREATE TABLE centre_mock_series (
 id TEXT PRIMARY KEY,title TEXT NOT NULL,created_by TEXT NOT NULL
);
ALTER TABLE centre_live_mocks ADD COLUMN series_id TEXT REFERENCES centre_mock_series(id);
ALTER TABLE centre_live_mocks ADD COLUMN late_minutes INTEGER CHECK(late_minutes BETWEEN 0 AND 300);
ALTER TABLE centre_live_mocks ADD COLUMN release_at INTEGER;
ALTER TABLE centre_live_mocks ADD COLUMN cancelled_at INTEGER;
ALTER TABLE centre_live_registrations ADD COLUMN show_alias INTEGER NOT NULL DEFAULT 1 CHECK(show_alias IN (0,1));
CREATE TABLE centre_mock_review (
 sequence INTEGER PRIMARY KEY, test_id TEXT NOT NULL,user_id TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('eligible','excluded')),score_half INTEGER CHECK(score_half>=0),
 reason TEXT NOT NULL,actor_id TEXT NOT NULL,created_at INTEGER NOT NULL,
 FOREIGN KEY(test_id,user_id) REFERENCES centre_live_registrations(test_id,user_id)
);
CREATE INDEX centre_mock_review_latest ON centre_mock_review(test_id,user_id,sequence DESC);
CREATE TRIGGER centre_mock_review_immutable BEFORE UPDATE ON centre_mock_review
BEGIN SELECT RAISE(ABORT,'Standings reviews are append-only'); END;
CREATE TRIGGER centre_live_event_entry BEFORE INSERT ON centre_attempts
WHEN EXISTS(SELECT 1 FROM centre_live_mocks l WHERE l.test_id=NEW.test_id AND
 (l.cancelled_at IS NOT NULL OR (l.late_minutes IS NOT NULL
  AND CAST(unixepoch('subsec')*1000 AS INTEGER)>=l.starts_at+MAX(1,l.late_minutes)*60000)))
BEGIN SELECT RAISE(ABORT,'Live event entry has closed'); END;
CREATE TRIGGER centre_live_paper_freeze BEFORE UPDATE OF items,duration ON centre_tests
WHEN EXISTS(SELECT 1 FROM centre_live_mocks WHERE test_id=OLD.id)
 AND (NEW.items IS NOT OLD.items OR NEW.duration IS NOT OLD.duration)
BEGIN SELECT RAISE(ABORT,'Scheduled examination paper is frozen'); END;
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0125','Scheduled examination series and standings review','live-exams-phase-3-07');

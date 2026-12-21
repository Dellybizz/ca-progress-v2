-- Private playback observations, separate from chapter progress and formal completion.
CREATE TABLE IF NOT EXISTS published_video_study(
 user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 upload_id TEXT NOT NULL REFERENCES uploaded_resources(id) ON DELETE CASCADE,
 source_hash TEXT NOT NULL CHECK(length(source_hash)=64),
 duration_seconds REAL NOT NULL CHECK(duration_seconds>0 AND duration_seconds<=604800),
 position_seconds REAL NOT NULL CHECK(position_seconds>=0 AND position_seconds<=duration_seconds),
 captured_at INTEGER NOT NULL CHECK(captured_at>=0),
 ranges_json TEXT NOT NULL CHECK(json_valid(ranges_json) AND length(ranges_json)<=16000),
 watched_seconds REAL NOT NULL CHECK(watched_seconds>=0 AND watched_seconds<=duration_seconds),
 version INTEGER NOT NULL DEFAULT 1,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,upload_id,source_hash)
);
CREATE INDEX IF NOT EXISTS published_video_study_recent ON published_video_study(user_id,captured_at DESC);
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0139','Private published video study progress','published-video-study');

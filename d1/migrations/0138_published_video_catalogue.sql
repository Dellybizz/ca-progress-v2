-- Explicit, revision-pinned publication; existing uploads remain personal/shared files.
CREATE TABLE IF NOT EXISTS published_videos(
 upload_id TEXT PRIMARY KEY REFERENCES uploaded_resources(id) ON DELETE CASCADE,
 source_hash TEXT NOT NULL,
 source_key TEXT NOT NULL,
 published_by TEXT NOT NULL,
 rights_reference TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('published','withdrawn')),
 published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS published_videos_browse ON published_videos(state,published_at DESC);
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0138','Explicit published video catalogue','published-video-catalogue');

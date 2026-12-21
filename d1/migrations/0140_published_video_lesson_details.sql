-- Staff-authored learning metadata belongs to the exact published source revision.
CREATE TABLE IF NOT EXISTS published_video_lesson_details(
 upload_id TEXT NOT NULL REFERENCES uploaded_resources(id) ON DELETE CASCADE,
 source_hash TEXT NOT NULL CHECK(length(source_hash)=64),
 sequence_order INTEGER CHECK(sequence_order IS NULL OR sequence_order BETWEEN 1 AND 10000),
 details_json TEXT NOT NULL CHECK(json_valid(details_json) AND length(CAST(details_json AS BLOB))<=95000),
 updated_by TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(upload_id,source_hash)
);
CREATE INDEX IF NOT EXISTS published_video_lesson_order ON published_video_lesson_details(sequence_order,upload_id);
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0140','Revision-pinned lecture chapters captions and ordering','published-video-lesson-details');

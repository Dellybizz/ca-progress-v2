-- A processing record belongs to a verified source revision, not a publication.
CREATE TABLE IF NOT EXISTS video_transcode_jobs(
 resource_id TEXT NOT NULL REFERENCES uploaded_resources(id) ON DELETE CASCADE,
 source_hash TEXT NOT NULL CHECK(length(source_hash)=64),
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','ready','failed','cancelled')),
 attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt_at INTEGER NOT NULL DEFAULT 0,
 lease_id TEXT,
 lease_until INTEGER,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 failure_code TEXT,
 PRIMARY KEY(resource_id,source_hash)
);
CREATE INDEX IF NOT EXISTS video_transcode_claim ON video_transcode_jobs(state,next_attempt_at,lease_until);
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0141','Automatic video transcode job leases','video-transcode-jobs');

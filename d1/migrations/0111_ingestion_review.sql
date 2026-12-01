-- Phase 1.05 private extraction staging and human-approved handoff.
ALTER TABLE cp_ingestion_jobs ADD COLUMN lease_token TEXT;
ALTER TABLE cp_ingestion_jobs ADD COLUMN options_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(options_json));

CREATE TABLE cp_ingestion_pages (
  job_id TEXT NOT NULL REFERENCES cp_ingestion_jobs(id),
  input_role TEXT NOT NULL CHECK(input_role IN ('paper','answer')),
  page INTEGER NOT NULL CHECK(page>0),
  extraction_json TEXT NOT NULL CHECK(json_valid(extraction_json)),
  PRIMARY KEY(job_id,input_role,page)
);

CREATE TABLE cp_ingestion_reviews (
  job_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_ingestion_jobs(id),
  baseline_json TEXT NOT NULL CHECK(json_valid(baseline_json)),
  draft_json TEXT NOT NULL CHECK(json_valid(draft_json)),
  issues_json TEXT NOT NULL CHECK(json_valid(issues_json)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cp_ingestion_review_events (
  job_id TEXT NOT NULL REFERENCES cp_ingestion_reviews(job_id),
  revision INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('corrected','approved','rejected')),
  evidence TEXT NOT NULL CHECK(json_valid(evidence)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(job_id,revision)
);

CREATE TABLE cp_ingestion_handoffs (
  file_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_document_files(id),
  job_id TEXT NOT NULL UNIQUE REFERENCES cp_ingestion_reviews(job_id),
  approved_json TEXT NOT NULL CHECK(json_valid(approved_json)),
  approved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cp_ingestion_errors (
  job_id TEXT NOT NULL REFERENCES cp_ingestion_jobs(id),
  failure_number INTEGER NOT NULL,
  checkpoint TEXT NOT NULL CHECK(json_valid(checkpoint)),
  code TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(job_id,failure_number)
);

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0111','Material ingestion and reviews','academic-phase-1');

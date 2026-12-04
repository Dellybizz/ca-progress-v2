CREATE TABLE cp_direct_question_submissions (
  question_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  schema_version INTEGER NOT NULL CHECK (schema_version = 1),
  submitted_by TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL CHECK (length(payload_sha256) = 64),
  source_json TEXT CHECK (source_json IS NULL OR json_valid(source_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (question_id, revision),
  FOREIGN KEY (question_id, revision)
    REFERENCES cp_question_bank_versions(question_id, revision)
);

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit) VALUES('0127','direct_question_submissions','direct-question-phase1');

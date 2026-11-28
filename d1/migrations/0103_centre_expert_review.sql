CREATE TABLE centre_expert_grants (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
 credits INTEGER NOT NULL CHECK(credits BETWEEN 1 AND 100),
 issued_by TEXT NOT NULL,
 issued_at INTEGER NOT NULL
);
CREATE INDEX centre_expert_grants_owner ON centre_expert_grants(user_id);
CREATE TABLE centre_expert_reviews (
 id TEXT PRIMARY KEY,
 attempt_id TEXT NOT NULL UNIQUE,
 user_id TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','checking','delivered','followup')),
 reviewer_id TEXT,
 marks TEXT CHECK(marks IS NULL OR json_valid(marks)),
 feedback TEXT,
 checked_file TEXT,
 requested_at INTEGER NOT NULL,
 delivered_at INTEGER,
 followup TEXT,
 reply TEXT,
 FOREIGN KEY(attempt_id,user_id) REFERENCES centre_attempts(id,user_id) ON DELETE CASCADE
);
CREATE INDEX centre_expert_queue ON centre_expert_reviews(state,requested_at);
CREATE INDEX centre_expert_reviews_owner ON centre_expert_reviews(user_id);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0103','expert test centre paper checking','test-centre-phase-5');

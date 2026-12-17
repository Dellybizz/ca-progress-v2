CREATE TABLE IF NOT EXISTS my_files_2_authorization_codes (
  code_hash TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  nonce TEXT,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS my_files_2_authorization_expiry
  ON my_files_2_authorization_codes(expires_at);

INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0136','Short-lived single-use My Files 2.0 authorization codes','my-files-2-signin');

CREATE TABLE IF NOT EXISTS resource_ai_daily_usage (
  user_id TEXT NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  requests INTEGER NOT NULL CHECK(requests BETWEEN 1 AND 10),
  PRIMARY KEY (user_id, day)
);
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0108','daily Resource AI request counters','resource-ai-pilot');

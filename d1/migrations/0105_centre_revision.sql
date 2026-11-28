ALTER TABLE centre_tests ADD COLUMN owner_id TEXT REFERENCES app_users(user_id) ON DELETE CASCADE;
CREATE INDEX centre_tests_owner ON centre_tests(owner_id,published_at DESC);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0105','private revision tests and PYQ intelligence','test-centre-phase-7');

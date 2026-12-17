-- Only the temporary authorization-code store belongs to the retired integration.
-- Keep all user files, resource metadata, workspace entries, versions and storage untouched.
DROP INDEX IF EXISTS my_files_2_authorization_expiry;
DROP TABLE IF EXISTS my_files_2_authorization_codes;
INSERT OR IGNORE INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0137','Retire My Files 2.0 authorization-code storage','retire-my-files-2');

ALTER TABLE centre_attempts ADD COLUMN upload_only INTEGER NOT NULL DEFAULT 0 CHECK (upload_only IN (0, 1));
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0131','Pin upload-only answering on new test attempts','upload-only-answering');

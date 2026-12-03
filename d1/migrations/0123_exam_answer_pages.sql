ALTER TABLE centre_scripts ADD COLUMN page_order INTEGER;
ALTER TABLE centre_scripts ADD COLUMN question_id TEXT;
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0123','Ordered examination answer pages','examination-player-phase-3-04');

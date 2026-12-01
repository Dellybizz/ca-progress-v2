-- Additive repository workflow over the Phase 1.03 document catalogue.
ALTER TABLE cp_source_documents ADD COLUMN document_kind TEXT
  CHECK(document_kind IN ('question-paper','answer','combined','reference'));
ALTER TABLE cp_source_documents ADD COLUMN section_node_id TEXT REFERENCES cp_taxonomy_nodes(id);
ALTER TABLE cp_source_documents ADD COLUMN original_series_designation TEXT;
ALTER TABLE cp_document_files ADD COLUMN original_filename TEXT;

CREATE TABLE cp_document_repository_state (
  document_id TEXT PRIMARY KEY NOT NULL REFERENCES cp_source_documents(id),
  stage TEXT NOT NULL DEFAULT 'discovered' CHECK(stage IN
    ('discovered','imported','extracted','under-review','verified','approved','published','rejected','archived','superseded')),
  current_original_id TEXT REFERENCES cp_document_files(id),
  approved_file_id TEXT REFERENCES cp_document_files(id),
  rights_evidence TEXT,
  adaptation_allowed INTEGER NOT NULL DEFAULT 0 CHECK(adaptation_allowed IN (0,1)),
  actor_id TEXT NOT NULL,
  evidence TEXT NOT NULL,
  generation INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cp_document_repository_events (
  document_id TEXT NOT NULL REFERENCES cp_document_repository_state(document_id),
  generation INTEGER NOT NULL,
  stage TEXT NOT NULL,
  original_file_id TEXT REFERENCES cp_document_files(id),
  release_file_id TEXT REFERENCES cp_document_files(id),
  rights_state TEXT NOT NULL,
  rights_evidence TEXT,
  adaptation_allowed INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  evidence TEXT NOT NULL,
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(document_id,generation)
);

CREATE TRIGGER cp_document_repository_event_create AFTER INSERT ON cp_document_repository_state BEGIN
  INSERT INTO cp_document_repository_events(document_id,generation,stage,original_file_id,release_file_id,
    rights_state,rights_evidence,adaptation_allowed,actor_id,evidence)
  SELECT NEW.document_id,NEW.generation,NEW.stage,NEW.current_original_id,NEW.approved_file_id,
    rights_state,NEW.rights_evidence,NEW.adaptation_allowed,NEW.actor_id,NEW.evidence
  FROM cp_source_documents WHERE id=NEW.document_id;
END;

CREATE TRIGGER cp_document_repository_event_change AFTER UPDATE ON cp_document_repository_state BEGIN
  INSERT INTO cp_document_repository_events(document_id,generation,stage,original_file_id,release_file_id,
    rights_state,rights_evidence,adaptation_allowed,actor_id,evidence)
  SELECT NEW.document_id,NEW.generation,NEW.stage,NEW.current_original_id,NEW.approved_file_id,
    rights_state,NEW.rights_evidence,NEW.adaptation_allowed,NEW.actor_id,NEW.evidence
  FROM cp_source_documents WHERE id=NEW.document_id;
END;

-- Restrict global duplicate detection to imports managed by this service.
CREATE UNIQUE INDEX cp_repository_original_checksum ON cp_document_files(sha256)
  WHERE role='original' AND original_filename IS NOT NULL;

CREATE TRIGGER cp_repository_metadata_keep BEFORE UPDATE ON cp_source_documents
WHEN EXISTS(SELECT 1 FROM cp_document_repository_state WHERE document_id=OLD.id)
  AND (OLD.document_kind IS NOT NEW.document_kind OR OLD.section_node_id IS NOT NEW.section_node_id
    OR OLD.original_series_designation IS NOT NEW.original_series_designation
    OR OLD.official_url IS NOT NEW.official_url OR OLD.publication_date IS NOT NEW.publication_date)
BEGIN SELECT RAISE(ABORT,'Repository provenance is immutable'); END;

INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0110','Document repository workflow','academic-phase-1');

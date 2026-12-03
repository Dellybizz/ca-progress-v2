CREATE TABLE cp_publication_manifests (
  file_id TEXT PRIMARY KEY REFERENCES cp_document_files(id),
  actor_id TEXT NOT NULL,
  manifest_json TEXT NOT NULL CHECK(json_valid(manifest_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER cp_publication_manifest_immutable BEFORE UPDATE ON cp_publication_manifests
BEGIN SELECT RAISE(ABORT,'Publication manifest is immutable'); END;
CREATE TABLE cp_academic_publication_outbox (
  file_id TEXT PRIMARY KEY REFERENCES cp_publication_manifests(file_id),
  document_id TEXT NOT NULL REFERENCES cp_source_documents(id),
  state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','waiting','indexed','blocked','failed','withdrawn')),
  ingestion_id TEXT REFERENCES cp_ingestion_jobs(id),
  attempts INTEGER NOT NULL DEFAULT 0,
  due_ms INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  report_json TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(report_json)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX cp_publication_due ON cp_academic_publication_outbox(state,due_ms);
CREATE TRIGGER cp_publication_enqueue AFTER UPDATE OF stage ON cp_document_repository_state
WHEN NEW.stage='published' AND OLD.stage<>'published' AND NEW.approved_file_id=NEW.current_original_id
BEGIN
  INSERT INTO cp_academic_publication_outbox(file_id,document_id)
  SELECT f.file_id,NEW.document_id FROM cp_publication_manifests f WHERE f.file_id=NEW.approved_file_id
  ON CONFLICT(file_id) DO NOTHING;
END;
CREATE TABLE cp_publication_items (
  file_id TEXT NOT NULL REFERENCES cp_academic_publication_outbox(file_id),
  printed_label TEXT NOT NULL,
  master_id TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  occurrence_id TEXT REFERENCES cp_question_occurrences(id),
  PRIMARY KEY(file_id,printed_label)
);
CREATE TRIGGER cp_publication_withdraw AFTER UPDATE OF stage ON cp_document_repository_state
WHEN OLD.stage='published' AND NEW.stage<>'published'
BEGIN
  UPDATE cp_academic_publication_outbox SET state='withdrawn',lease=NULL,updated_at=CURRENT_TIMESTAMP
    WHERE document_id=NEW.document_id AND file_id=OLD.approved_file_id;
END;
CREATE INDEX cp_publication_item_question ON cp_publication_items(master_id,revision);
DROP VIEW cp_public_question_headers;
CREATE VIEW cp_public_question_headers AS
SELECT v.question_id,v.revision,v.level,v.subject,v.chapter,v.scheme,v.title,v.marks_half
FROM question_versions v
WHERE v.state='published' AND (
  NOT EXISTS(SELECT 1 FROM cp_publication_items i
    WHERE i.master_id=v.question_id AND i.revision=v.revision)
  OR EXISTS(SELECT 1 FROM cp_publication_items i
    JOIN cp_academic_publication_outbox j ON j.file_id=i.file_id
    JOIN cp_document_repository_state s ON s.document_id=j.document_id
    JOIN cp_source_documents d ON d.id=s.document_id
    WHERE i.master_id=v.question_id AND i.revision=v.revision
      AND i.occurrence_id IS NOT NULL AND s.stage='published' AND d.rights_state='authorized'
      AND s.approved_file_id=i.file_id AND s.current_original_id=i.file_id)
);
INSERT INTO _ca_schema_migrations(version,description,source_freeze_commit)
VALUES('0126','Immutable academic manifests and publication outbox','academic-publication-4-05');
